export function voteRegion(country) {
  return country === 'JP' ? 'domestic'
    : /^[A-Z]{2}$/.test(country ?? '') && country !== 'XX' ? 'overseas'
    : 'unclassified';

}

export function onRequestGet({ request }) {
  return Response.json({ region: voteRegion(request.cf?.country) }, { headers: { 'Cache-Control': 'no-store' } });
}
