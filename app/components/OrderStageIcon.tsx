export default function OrderStageIcon({stage}:{stage:string}) {
 const paths:Record<string,string>={
  all:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  pending_review:'M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16 M9 15h6 M12 12v6',
  awaiting_payment:'M12 8v4l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  payment_under_review:'M14 14l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M7 10l2 2 4-4',
  payment_confirmed:'M8 12l3 3 5-6 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  archive:'M3 3h18v5H3z M5 8v13h14V8 M9 12h6',
 };
 return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[stage]||paths.all}/></svg>;
}
