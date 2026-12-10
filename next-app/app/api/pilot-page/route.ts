// A HTML 원문은 배포하거나 읽지 않는다.
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){return Response.json({retired:true,site:'B'},{status:410,headers:{'Cache-Control':'no-store'}});}
