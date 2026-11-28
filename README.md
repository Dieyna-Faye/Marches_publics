# SunuMarchés (ProcureAI) — Plateforme Intelligente de Gestion des Marchés Publics
### Projet de Fin de Formation (PFF) — ISEP Diamniadio

Plateforme dématérialisée d'assistance et de sécurisation du cycle complet de passation des marchés publics (de la planification à l'attribution et au suivi contractuel), intégrant une assistance par Intelligence Artificielle explicable (OCR, conformité des pièces, détection d'anomalies financières, détection de collusion réseau).

---

## 🔑 Identifiants de Connexion par Acteur / Profil

Pour tester et évaluer chaque espace utilisateur, voici l'ensemble des comptes préconfigurés et prêts à l'emploi.

### Comptes de Démonstration (5 Acteurs Clés)

> **Mot de passe commun :** `MotDePasse123!` (généré par `npm run seed`, voir `Backend/src/seed/seed.js`)

| Rôle / Acteur | Nom du compte | Identifiant (Email) | Espace & Responsabilités Métiers |
| :--- | :--- | :--- | :--- |
| **👑 Administrateur** | Admin Demo | `admin@marche.gov` | **Administration :** Supervision globale de la plateforme, gestion des comptes utilisateurs, attribution des rôles et habilitations, audit global. |
| **🏛️ Autorité Contractante** | Awa Diallo | `autorite@marche.gov` | **Espace Acheteur :** Création des DAO, publication des appels d'offres, clôture des soumissions, attribution définitive et publication des résultats. |
| **🏢 Fournisseur 1** | Cheikh Ndiaye *(SARL Construction Plus)* | `supplier1@fournisseur.sn` | **Espace Candidat :** Consultation des marchés ouverts, préparation et dépôt d'offres sous pli scellé, obtention du récépissé horodaté avec hash SHA-256. |
| **🏢 Fournisseur 2** | Aminata Ba *(EURL Bâtiment Sud)* | `supplier2@fournisseur.sn` | **Espace Candidat :** Dépôt d'offres concurrentes, suivi de statut (reçu, en évaluation, attribué ou rejeté). |
| **⚖️ Commission d’Évaluation** | Moussa Fall | `commission@marche.gov` | **Espace Commission :** Tenue formelle de la séance d'ouverture des plis (génération du PV), vérification administrative, notation technique et financière assistée par IA. |
| **🔍 Auditeur / Contrôleur** | Fatou Sow | `auditeur@marche.gov` | **Espace Contrôle :** Consultation des journaux d'audit inaltérables, traçabilité des opérations, inspection des alertes IA de suspicion de collusion ou fraude. |

> Le script de seed recrée aussi un appel d'offres déjà attribué avec un contrat de suivi d'exécution (Module 6), pour tester directement les écrans de contrat/paiements/jalons sans refaire tout le cycle de soumission.

---

## 🚀 Démarrage Rapide des Composants

Les commandes ci-dessous sont celles qui existent réellement dans les `package.json` du projet (vérifiées en exécution). Par défaut, le backend utilise **SQLite** (zéro installation de base de données requise) — MySQL/PostgreSQL restent possibles via `.env` mais demandent d'installer le driver correspondant (`mysql2` ou `pg`), non fourni par défaut.

### 1. Démarrer le Backend (Node.js / Express)

```bash
cd Backend
npm install
cp .env.example .env          # garder DB_DIALECT=sqlite pour demarrer sans rien installer
npm run seed                   # cree/recree la base + les 5 comptes de demo (ecrase les donnees existantes)
npm start                      # ou: npm run dev (redemarrage auto)
```
> API accessible sur `http://localhost:4000/api`.

### 2. Démarrer le Microservice d'Intelligence Artificielle (FastAPI)

```bash
cd IA/AI_Service
python3 -m venv venv
source venv/bin/activate       # Windows : venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env           # adapter AI_PORT si le port par defaut est deja utilise
python main.py
```
> Microservice IA accessible sur `http://localhost:<AI_PORT>` (5000 par défaut — sur macOS, ce port est souvent déjà pris, changez `AI_PORT` dans `IA/AI_Service/.env` le cas échéant). Pensez à reporter la même valeur dans `Backend/.env` (`AI_SERVICE_URL`).

### 3. Démarrer le Frontend (React 19 + Vite)

```bash
cd front_marche_public-main/front_marche_public-main
npm install
cp .env.example .env            # VITE_API_URL doit pointer vers l'API backend (http://localhost:4000/api)
npm run dev
```
> Interface web accessible sur `http://localhost:5173`.

⚠️ **Dossier `projet_PFF-main/` :** c'est une copie historique dupliquée de `Backend/` et `IA/`, désynchronisée du code actuel. Le code de référence est à la racine (`Backend/`, `IA/`, `front_marche_public-main/`) — ne pas développer dans `projet_PFF-main/`.

---

## 🔒 Principes Clés de Sécurité et Métier Implémentés

1. **Scellement Cryptographique des Plis (Zero-Knowledge) :**
   - Avant la date limite de soumission et la séance officielle d'ouverture, les montants financiers et documents des offres sont scellés et inaccessibles côté backend et frontend.
   - Les candidatures apparaissent sous forme d'empreintes anonymisées : *"Pli scellé n°X"*.
2. **Procès-Verbal d'Ouverture des Plis :**
   - La commission d'évaluation déclenche formellement la séance d'ouverture des plis via l'action dédiée, horodatant l'événement et générant le PV d'ouverture.
3. **Non-Répudiation & Horodatage (SHA-256) :**
   - Chaque dépôt d'offre génère un récépissé électronique inaltérable contenant l'empreinte SHA-256 de la soumission.
4. **Assistance IA Explicable & Non-Décisionnelle :**
   - L'IA intervient en support (OCR des attestations fiscales/sociales, détection statistique des anomalies de prix via Isolation Forest, graphes de collusion réseau).
   - Aucune attribution n'est automatique : la décision souveraine appartient à la commission et à l'autorité contractante.
5. **Traçabilité & Journaux d'Audit :**
   - Enregistrement immuable de chaque action sensible dans les logs d'audit avec IP, horodatage et rôle de l'opérateur.

