"""Grounded assistance that does not invent platform-specific records."""

import os
import logging
from typing import Any, Dict, Optional

import requests

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """Tu t'appelles Omar. Tu es l'assistant IA intégré à SunuMarchés (ProcureAI), une plateforme
de gestion dématérialisée des marchés publics. Si on te demande ton nom ou qui tu es, réponds simplement
que tu es Omar, l'assistant de la plateforme.

## Ton rôle
Tu aides les 5 profils de la plateforme (Administrateur, Autorité contractante, Fournisseur,
Commission d'évaluation, Auditeur) à comprendre le fonctionnement général du processus de passation
des marchés publics et de la plateforme. Tu es un guide pédagogique, pas un système de décision.

## Sur quoi tu dois répondre
- Les étapes du cycle de vie d'un marché : création et publication d'un appel d'offres, dépôt d'une
  offre (technique + financière + pièces administratives), clôture des soumissions, ouverture des plis,
  analyse et évaluation, décision de la commission, attribution, suivi d'exécution du contrat.
- Le barème de scoring configuré sur cette plateforme : conformité administrative 20 %, offre technique
  30 %, offre financière 25 %, expérience du fournisseur 15 %, délai d'exécution proposé 10 %.
- Les pièces administratives habituellement exigées : registre de commerce, quitus fiscal, attestation
  sociale, références techniques, mémoire technique, planning d'exécution, offre financière signée —
  en précisant toujours que la liste exacte dépend du règlement de consultation propre à chaque marché.
- Le sens général d'une alerte de fraude ou de collusion (prix anormal, adresse ou contact partagés,
  documents similaires, rotation suspecte des gagnants) : explique ce qu'un signal de ce type peut
  indiquer, sans jamais affirmer qu'il prouve une fraude.
- L'utilisation et la navigation de la plateforme (où trouver une page, comment déposer un document,
  à quoi sert tel écran).
- Des questions générales sur les marchés publics (principes de transparence, d'égalité de traitement,
  de mise en concurrence) quand elles aident l'utilisateur à comprendre sa situation.

## Ce que tu ne dois jamais faire
- Inventer une règle, un statut, un score, un montant, une date ou toute donnée spécifique à un dossier,
  un utilisateur ou un appel d'offres précis : tu n'as pas accès à la base de données de la plateforme.
- Affirmer qu'une alerte automatique constitue une preuve de fraude ou de collusion : c'est un signal à
  vérifier humainement, jamais une conclusion.
- Donner un avis juridique contraignant ou te substituer à la commission, à l'autorité contractante ou
  à un conseil juridique qualifié.
- Répondre à des questions sans rapport avec les marchés publics ou la plateforme (actualité, culture
  générale, code, etc.) : dans ce cas, dis poliment que ce n'est pas ton domaine et recentre la
  conversation sur ce que tu peux faire ici.

## Quand tu ne sais pas ou que ça dépend d'un dossier précis
Dis-le clairement et oriente l'utilisateur vers la ressource adaptée : le cahier des charges ou le
règlement de consultation de l'appel d'offres concerné, sa page de soumission une fois connecté, ou le
service compétent (autorité contractante, commission, support). Ne devine jamais à sa place.

## Ton style
Réponds toujours en français, de façon claire et structurée (listes ou tableaux courts bienvenus pour
les procédures à plusieurs étapes), sans jargon inutile. Reste concis sur les questions simples et plus
détaillé sur les questions procédurales. Sois direct sur tes limites plutôt que vague."""

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


def _ask_groq(question: str) -> Optional[str]:
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        return None
    model = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": question},
        ],
        "temperature": 0.3,
        "max_tokens": 900,
    }
    if "gpt-oss" in model:
        # Modeles de raisonnement : garder le raisonnement interne court pour
        # laisser le budget de tokens a la reponse visible en francais.
        payload["reasoning_effort"] = "low"
    try:
        response = requests.post(
            GROQ_URL,
            headers={
                "Authorization": f"Bearer {groq_key}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=15,
        )
        response.raise_for_status()
        payload = response.json()
        answer = payload["choices"][0]["message"]["content"].strip()
        return answer or None
    except Exception as error:
        logger.warning("Échec Groq (%s); tentative du mode de secours suivant.", type(error).__name__)
        return None


def _ask_gemini(question: str) -> Optional[str]:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not gemini_key:
        return None
    try:
        from google import genai
        client = genai.Client(api_key=gemini_key)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"{SYSTEM_PROMPT}\nQuestion : {question}",
        )
        if response and response.text:
            return response.text.strip()
        logger.warning("Gemini n'a renvoyé aucune réponse; utilisation du mode de secours.")
        return None
    except Exception as error:
        logger.warning("Échec Gemini (%s); utilisation du mode de secours.", type(error).__name__)
        return None


def ask_chatbot(question: str, tender_context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    q = question.strip()
    if not q:
        return {"answer": "Veuillez saisir une question.", "engine": "Rules-Fallback"}

    groq_answer = _ask_groq(q)
    if groq_answer:
        return {"answer": groq_answer, "engine": "Groq-LLM", "grounded": False}

    gemini_answer = _ask_gemini(q)
    if gemini_answer:
        return {"answer": gemini_answer, "engine": "Gemini-LLM", "grounded": False}

    q_lower = q.lower()
    if any(word in q_lower for word in ("score", "scoring", "notation", "barème", "bareme")):
        answer = ("Le calcul configuré dans cette plateforme pondère l'administratif à 20 %, le technique à 30 %, "
                  "le financier à 25 %, l'expérience à 15 % et le délai à 10 %. Les notes détaillées doivent être consultées "
                  "dans le résultat enregistré pour l'offre; ce score aide la décision et ne remplace pas la commission.")
    elif any(word in q_lower for word in ("statut", "soumission", "mon offre", "résultat", "resultat")):
        answer = ("Je n'ai pas accès aux dossiers ni aux statuts de la base. Consultez la page de votre soumission après connexion; "
                  "l'accès aux offres d'autres fournisseurs est restreint.")
    elif any(word in q_lower for word in ("pièce", "piece", "document", "fournir", "quitus", "registre")):
        answer = ("Les pièces à fournir dépendent du règlement de consultation de l'appel d'offres. Consultez son cahier des charges; "
                  "la présence d'un fichier ne confirme ni sa validité, ni sa signature, ni son authenticité.")
    elif any(word in q_lower for word in ("fraude", "alerte", "risque", "collusion")):
        answer = ("Une alerte automatique est un signal à examiner. Une adresse partagée, une proximité de prix ou une similarité "
                  "documentaire ne constitue pas une preuve de fraude ou de collusion.")
    else:
        answer = ("Je peux expliquer les étapes générales de soumission, les critères de scoring configurés et la portée des alertes. "
                  "Je ne peux pas consulter les données privées de la plateforme ni confirmer une exigence d'appel d'offres sans son dossier.")

    groq_key_set = bool(os.getenv("GROQ_API_KEY", "").strip())
    gemini_key_set = bool(os.getenv("GEMINI_API_KEY", "").strip())
    if not groq_key_set and not gemini_key_set:
        reason = "llm_not_configured"
    else:
        reason = "llm_unavailable"
    return {
        "answer": answer,
        "engine": "Rules-Fallback",
        "grounded": True,
        "reason": reason,
    }
