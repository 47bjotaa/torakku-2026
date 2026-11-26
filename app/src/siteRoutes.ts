export function siteSurface(pathname:string):'public'|'management'|'not-found'{
 if(pathname==='/'||pathname==='/public.html')return 'public'
 if(pathname==='/gestion'||pathname.startsWith('/gestion/'))return 'management'
 return 'not-found'
}
