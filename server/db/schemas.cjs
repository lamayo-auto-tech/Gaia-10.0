const mongoose = require('mongoose');
const { encrypt, decrypt } = require('../utils/crypto.cjs');
const bcrypt = require('bcrypt');

const UserSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true }, // Armazenará o hash bcrypt
    api_keys: { 
        type: String, // Armazena a string criptografada
        default: '[]',
        get: (v) => {
            try {
                return JSON.parse(decrypt(v));
            } catch (e) {
                return [];
            }
        },
        set: (v) => {
            try {
                return encrypt(JSON.stringify(v));
            } catch (e) {
                return encrypt('[]');
            }
        }
    },
    created_at: { type: Date, default: Date.now },
    updated_at: { type: Date, default: Date.now }
});

// Middleware para hashear a senha antes de salvar
UserSchema.pre('save', async function(next) {
    if (this.isModified('password')) {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    }
    this.updated_at = Date.now();
    next();
});

const CampanhaSchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    titulo: { type: String, required: true },
    publico: String,
    orcamento: { type: Number, default: 0.00 },
    data_disparo: Date,
    status: { type: String, default: 'draft' }, // draft, active, completed
    relatorio: { type: Object, default: {} },
    created_at: { type: Date, default: Date.now },
    updated_at: { type: Date, default: Date.now }
});

const LogSchema = new mongoose.Schema({
    action: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    ip: String,
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

const User = mongoose.model('User', UserSchema);
const Campanha = mongoose.model('Campanha', CampanhaSchema);
const Log = mongoose.model('Log', LogSchema);

module.exports = { User, Campanha, Log };
