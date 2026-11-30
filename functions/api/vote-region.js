export function onRequestGet({ request }) {
  const country = request.cf?.country;
  const region = country === 'JP' ? 'domestic'
    : /^[A-Z]{2}$/.test(country ?? '') && country !== 'XX' ? 'overseas'
    : 'unclassified';

  return Response.json({ region }, { headers: { 'Cache-Control': 'no-store' } });
}
