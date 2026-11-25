export type ArchiveRecord={id:string;year:string;month:number;client:string;filename:string;url:string}
// The optional archive is generated locally; real client records are not committed.
const archives=import.meta.glob<ArchiveRecord[]>('./client-archive.json',{eager:true,import:'default'})
const archive=archives['./client-archive.json']??[]
export default archive
