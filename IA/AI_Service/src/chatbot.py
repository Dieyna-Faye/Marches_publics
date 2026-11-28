"""Grounded assistance that does not invent platform-specific records."""

import os
import logging
from typing import Any, Dict, Optional

import requests

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "Tu t'appelles Omar, l'assistant IA de la plateforme de gestion des marchés publics. "
    "Si on te demande ton nom ou qui tu es, réponds que tu es Omar. "
    "Réponds en français comme assistant général de marchés publics. "
    "N'invente jamais une règle, une pièce obligatoire, un statut, un score ou une donnée de la plateforme. "
    "Tu n'as pas accès à la base de données. Pour une exigence propre à un appel d'offres, demande à l'utilisateur "
    "de consulter son dossier ou l'API autorisée. Précise les limites en cas d'incertitude."
)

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
