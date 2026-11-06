"""Replace only the existing Windows icon resources, preserving all executable code.

The pinned Electron executable is unsigned. No certificate or code section is
removed or bypassed. Signing, when configured, happens after branding.
"""
from pathlib import Path
import struct,sys,hashlib,json

def brand(executable, icon):
    raw=bytearray(Path(executable).read_bytes());source=bytes(raw)
    def u16(at):return struct.unpack_from('<H',raw,at)[0]
    def u32(at):return struct.unpack_from('<I',raw,at)[0]
    pe=u32(0x3c)
    if raw[:2]!=b'MZ' or raw[pe:pe+4]!=b'PE\0\0' or u16(pe+4)!=0x8664:raise ValueError('BRAND_EXPECTED_WINDOWS_X64')
    opt=pe+24
    if u16(opt)!=0x20b:raise ValueError('BRAND_EXPECTED_PE32PLUS')
    if any(struct.unpack_from('<II',raw,opt+112+4*8)):raise ValueError('BRAND_SIGNED_INPUT_REQUIRES_REVIEW')
    sections=[]
    for i in range(u16(pe+6)):
        at=opt+u16(pe+20)+40*i
        sections.append((bytes(raw[at:at+8]).rstrip(b'\0'),u32(at+12),u32(at+20),u32(at+16)))
    def file_offset(rva):
        for _,address,offset,size in sections:
            if address<=rva<address+size:return offset+rva-address
        raise ValueError('BRAND_INVALID_RESOURCE_ADDRESS')
    base=file_offset(u32(opt+112+2*8))
    def directory(offset):
        at=base+offset;entries={}
        for i in range(u16(at+12)+u16(at+14)):
            key,target=struct.unpack_from('<II',raw,at+16+i*8)
            if key&0x80000000:continue
            entries[key]=(target&0x7fffffff,bool(target&0x80000000))
        return entries
    types=directory(0)
    def resources(kind):
        offset,is_dir=types[kind]
        if not is_dir:raise ValueError('BRAND_INVALID_RESOURCE_TREE')
        result={}
        for ident,(folder,nested) in directory(offset).items():
            if not nested:raise ValueError('BRAND_INVALID_LANGUAGE_TREE')
            values=[]
            for _,(entry,is_dir) in directory(folder).items():
                if is_dir:raise ValueError('BRAND_INVALID_DATA_ENTRY')
                data=base+entry
                values.append((data,file_offset(u32(data)),u32(data+4)))
            result[ident]=values
        return result
    ico=Path(icon).read_bytes()
    if ico[:4]!=b'\0\0\1\0':raise ValueError('BRAND_INVALID_ICO')
    images={}
    for i in range(struct.unpack_from('<H',ico,4)[0]):
        width,height,_,_,planes,bits,size,offset=struct.unpack_from('<BBBBHHII',ico,6+16*i)
        images[(width or 256,height or 256)]=(ico[offset:offset+size],planes,bits)
    icons=resources(3);groups=resources(14);replaced=0
    for variants in groups.values():
        for _,group,size in variants:
            if size<6 or raw[group:group+4]!=b'\0\0\1\0':raise ValueError('BRAND_INVALID_GROUP_ICON')
            count=u16(group+4)
            if 6+count*14>size:raise ValueError('BRAND_INVALID_GROUP_SIZE')
            for i in range(count):
                entry=group+6+14*i;width=raw[entry] or 256;height=raw[entry+1] or 256;icon_id=u16(entry+12)
                image,planes,bits=images[(width,height)]
                for data,offset,capacity in icons[icon_id]:
                    if len(image)>capacity:raise ValueError('BRAND_ICON_EXCEEDS_EXISTING_RESOURCE:'+str(width)+':'+str(len(image))+':'+str(capacity))
                    raw[offset:offset+capacity]=image+b'\0'*(capacity-len(image));struct.pack_into('<I',raw,data+4,len(image));replaced+=1
                struct.pack_into('<HHI',raw,entry+4,planes,bits,len(image))
    if not replaced:raise ValueError('BRAND_NO_ICONS_REPLACED')
    for name,_,offset,size in sections:
        if name!=b'.rsrc' and raw[offset:offset+size]!=source[offset:offset+size]:raise ValueError('BRAND_CODE_SECTION_CHANGED')
    # A zero checksum is valid for this unsigned user application; signing tooling recalculates it.
    struct.pack_into('<I',raw,opt+64,0)
    Path(executable).write_bytes(raw)
    return {'iconsReplaced':replaced,'codeSectionsPreserved':True,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()}
if __name__=='__main__':print(json.dumps(brand(sys.argv[1],sys.argv[2])))
