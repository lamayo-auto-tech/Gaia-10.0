--
-- PostgreSQL database dump
--

\restrict ymbJuLFpm0GuMnje3cFJ5K2ove2slX7tOmvRp6KkMmbaltFkeiNbv6qyn1rdhDy

-- Dumped from database version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: price_product; Type: TABLE DATA; Schema: gaia_tax; Owner: postgres
--

COPY gaia_tax.price_product (sku, display_name, benefit_summary, sale_enabled, current_published_version, updated_at) FROM stdin;
tax_advocacia	GAIA TAX Advocacia	Carteira ate 15 CNPJs, 5 usuarios, dossie tecnico com fundamentacao legal e anotacoes por caso.	t	1	2026-12-07 17:35:10.615654+00
tax_contador	GAIA TAX Contador	Inclui carteira multi-CNPJs (ate 10 empresas), 3 usuarios e fila compartilhada com historico e PDF.	t	1	2026-12-07 17:35:10.622273+00
tax_empresarial	GAIA TAX Empresarial	Ate 150 CNPJs, 25 usuarios, gestao por equipes, revisao e consolidacao multi-unidades.	t	1	2026-12-07 17:35:10.628189+00
tax_escritorio	GAIA TAX Escritorio	Ate 50 CNPJs, 10 usuarios, conferencia em lote, dossie e fluxo de revisao por segundo usuario.	t	1	2026-12-07 17:35:10.633995+00
tax_individual	GAIA TAX Individual	Calculo manual, conferencia de NF-e, historico e PDF rastreavel para 1 CNPJ e 1 usuario.	t	1	2026-12-07 17:35:10.639645+00
\.


--
-- Data for Name: price_version; Type: TABLE DATA; Schema: gaia_tax; Owner: postgres
--

COPY gaia_tax.price_version (sku, version_no, cents, currency, months, limits_json, effective_at, published_at, actor_ref, reason) FROM stdin;
tax_advocacia	1	14990	BRL	1	{"cnpjs": 15, "usuarios": 5, "xml_ciclo": 1500, "manuais_ciclo": 1000}	2026-12-07 17:35:10.615654+00	2026-12-07 17:35:10.615654+00	23183b44-edce-4794-878b-155f90bfe999	Publicacao formal comercial GAIA TAX autorizada pelo proprietario
tax_contador	1	9990	BRL	1	{"cnpjs": 10, "usuarios": 3, "xml_ciclo": 1000, "manuais_ciclo": 500}	2026-12-07 17:35:10.622273+00	2026-12-07 17:35:10.622273+00	23183b44-edce-4794-878b-155f90bfe999	Publicacao formal comercial GAIA TAX autorizada pelo proprietario
tax_empresarial	1	59990	BRL	1	{"cnpjs": 150, "usuarios": 25, "xml_ciclo": 15000, "manuais_ciclo": 7500}	2026-12-07 17:35:10.628189+00	2026-12-07 17:35:10.628189+00	23183b44-edce-4794-878b-155f90bfe999	Publicacao formal comercial GAIA TAX autorizada pelo proprietario
tax_escritorio	1	29990	BRL	1	{"cnpjs": 50, "usuarios": 10, "xml_ciclo": 5000, "manuais_ciclo": 2500}	2026-12-07 17:35:10.633995+00	2026-12-07 17:35:10.633995+00	23183b44-edce-4794-878b-155f90bfe999	Publicacao formal comercial GAIA TAX autorizada pelo proprietario
tax_individual	1	4990	BRL	1	{"cnpjs": 1, "usuarios": 1, "xml_ciclo": 100, "manuais_ciclo": 100}	2026-12-07 17:35:10.639645+00	2026-12-07 17:35:10.639645+00	23183b44-edce-4794-878b-155f90bfe999	Publicacao formal comercial GAIA TAX autorizada pelo proprietario
\.


--
-- PostgreSQL database dump complete
--

\unrestrict ymbJuLFpm0GuMnje3cFJ5K2ove2slX7tOmvRp6KkMmbaltFkeiNbv6qyn1rdhDy

