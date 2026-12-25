/**
 * Description complète du raccourci iPhone, à coller telle quelle dans
 * « Décrire un raccourci » (app Raccourcis). Les valeurs d'accès y sont déjà,
 * pour n'avoir qu'un seul copier-coller à faire.
 */
export function ringRecipe(v: { login: string; email: string; password: string; send: string }): string {
  return `Crée un raccourci nommé Bague avec ces actions, dans cet ordre. Recopie les adresses, l'e-mail et le mot de passe exactement, sans rien changer.
1. Ouvrir l'app QRing.
2. Attendre 30 secondes.
3. Rechercher des échantillons de santé : type Nombre de pas, date de début dans les 3 derniers jours, groupés par jour.
4. Rechercher des échantillons de santé : type Sommeil, date de début dans les 3 derniers jours, sans groupement.
5. Rechercher des échantillons de santé : type Fréquence cardiaque, date de début dans les 3 derniers jours, sans groupement.
6. Texte final avec, sur des lignes séparées : PASDATE, date de début des pas, PAS, valeur des pas, DEBUT, date de début du sommeil, FIN, date de fin du sommeil, PHASE, valeur du sommeil, COEURDATE, date de début de la fréquence cardiaque, COEUR, valeur de la fréquence cardiaque.
7. Obtenir le contenu de l'URL ${v.login} avec la méthode POST et un corps JSON contenant : email (texte) = ${v.email} ; password (texte) = ${v.password} ; returnSecureToken (booléen) = vrai.
8. Obtenir la valeur du dictionnaire pour la clé idToken dans le résultat de l'action 7.
9. Obtenir le contenu de l'URL ${v.send} avec la méthode PATCH, un en-tête Authorization dont la valeur est le mot Bearer, un espace, puis la valeur de idToken, et un corps JSON contenant : fields (dictionnaire) contenant brut (dictionnaire) contenant stringValue (texte) = le texte final de l'action 6.
10. Afficher une notification : Bague envoyée.`;
}
