export const API = 'http://localhost:3000/api/projects';

// Ruft die API auf und liefert json.data – bei Fehlern wird die Meldung des Servers geworfen
export async function fetchJson(url, options) {
	const res = await fetch(url, options);
	const json = await res.json();
	if (!res.ok) throw new Error(json.error);
	return json.data;
}
