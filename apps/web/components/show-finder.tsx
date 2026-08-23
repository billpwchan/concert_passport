'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { CanonicalEventRecord, SavedEventRecord } from '@/db/events';
import { toggleEditorialSavedShow, useEditorialSavedShows } from '@/lib/client/editorial-saves';
import { primaryEventHref } from '@/lib/domain/event-link';
import type { DiscoveredEvent, MarketCode } from '@/lib/domain/types';
import { editorialShows } from '@/lib/editorial/spotlights';
import { usePreferences } from './preferences-provider';
import styles from './show-finder.module.css';

const markets: Array<'ALL' | MarketCode> = ['ALL','TW','HK','SG','JP','KR','TH','MY','PH','ID','VN','AU'];
const fallbackPalettes = [['#695cff','#ff315f'],['#007c82','#c9fbff'],['#ef5b24','#ffe16b'],['#8c31d8','#ff9dcc'],['#083b92','#61dafb']] as const;

function fallbackPalette(value:string){const hash=[...value].reduce((sum,character)=>sum+character.charCodeAt(0),0);return fallbackPalettes[hash%fallbackPalettes.length];}

type FinderShow = {
  id: string;
  canonicalId?: string;
  editorialId?: string;
  artist: string;
  tour: string;
  city: string;
  market: string;
  venue: string;
  startsAt: string;
  dateLabel: string;
  status: string;
  image: string;
  href: string;
  external: boolean;
};

type DiscoveryPayload = { events: DiscoveredEvent[]; errors: Array<{provider:string;message:string}>; error?:string };

function ShowLink({ show, children }: { show: FinderShow; children: React.ReactNode }) {
  return show.external
    ? <a href={show.href} target="_blank" rel="noreferrer">{children}</a>
    : <Link href={show.href}>{children}</Link>;
}

function formatDate(startsAt: string, timezone = 'UTC') {
  return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',timeZone:timezone}).format(new Date(startsAt)).toUpperCase();
}

export function ShowFinder({ catalogEvents, savedEvents, nowIso }: { catalogEvents: CanonicalEventRecord[]; savedEvents: SavedEventRecord[]; nowIso: string }) {
  const searchParams = useSearchParams();
  const { locale } = usePreferences();
  const zh = locale.startsWith('zh');
  const [mode,setMode] = useState<'artist'|'trip'>(()=>searchParams.get('mode')==='trip'?'trip':'artist');
  const [artist,setArtist] = useState(()=>searchParams.get('artist')?.slice(0,100)??'');
  const [market,setMarket] = useState<'ALL'|MarketCode>(()=>markets.includes(searchParams.get('market') as 'ALL'|MarketCode)?searchParams.get('market') as 'ALL'|MarketCode:'ALL');
  const [startDate,setStartDate] = useState(nowIso.slice(0,10));
  const [endDate,setEndDate] = useState(()=>new Date(Date.parse(nowIso)+365*86_400_000).toISOString().slice(0,10));
  const [live,setLive] = useState<DiscoveredEvent[]>([]);
  const [searched,setSearched] = useState(false);
  const [searching,setSearching] = useState(false);
  const [message,setMessage] = useState('');
  const [savedCatalog,setSavedCatalog] = useState(()=>new Set(savedEvents.map(event=>event.id)));
  const savedEditorial = useEditorialSavedShows();

  const initialShows = useMemo<FinderShow[]>(()=>{
    const editorial:FinderShow[] = editorialShows.map(show=>{
      const canonicalId=catalogEvents.find(event=>(event.artist??event.name).toLowerCase()===show.artist.toLowerCase()&&event.countryCode===show.market&&event.startsAt.slice(0,10)===show.startsAt.slice(0,10))?.id;
      return {id:show.id,editorialId:show.id,canonicalId,artist:show.artist,tour:show.tour,city:show.city,market:show.market,venue:show.venue,startsAt:show.startsAt,dateLabel:show.dateLabel,status:show.status,image:show.image,href:show.href,external:show.external};
    });
    const known = new Set(editorial.map(show=>`${show.artist.toLowerCase()}|${show.startsAt.slice(0,10)}|${show.market}`));
    const catalog = catalogEvents.filter(event=>!known.has(`${(event.artist??event.name).toLowerCase()}|${event.startsAt.slice(0,10)}|${event.countryCode}`)).map<FinderShow>(event=>{
      const target=primaryEventHref(event);
      return {id:event.id,canonicalId:event.id,artist:event.artist??event.name,tour:event.name,city:event.city??event.countryCode??'—',market:event.countryCode??'—',venue:event.venue??'',startsAt:event.startsAt,dateLabel:formatDate(event.startsAt,event.timezone),status:event.bestLinkRole==='ticket'?'Official tickets':'Official event',image:event.imageUrl?`/api/v1/events/${encodeURIComponent(event.id)}/image`:'',href:target.href,external:target.external};
    });
    return [...editorial,...catalog].sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  },[catalogEvents]);

  const liveShows = useMemo<FinderShow[]>(()=>live.map(event=>{
    const target=primaryEventHref(event);
    return {id:`${event.provider}-${event.providerEventId}`,canonicalId:event.canonicalId,artist:event.artist??(artist||event.name),tour:event.name,city:event.city??event.countryCode??'—',market:event.countryCode??'—',venue:event.venue??'',startsAt:event.startsAt,dateLabel:formatDate(event.startsAt,event.timezone),status:event.bestLinkRole==='ticket'?'Official tickets':'Official event',image:event.imageUrl&&event.canonicalId?`/api/v1/events/${encodeURIComponent(event.canonicalId)}/image`:event.imageUrl??'/visuals/arena-awaiting-v1.jpg',href:target.href,external:target.external};
  }),[artist,live]);

  const base = searched ? liveShows : initialShows;
  const visible = (market==='ALL'?base:base.filter(show=>show.market===market)).filter(show=>Date.parse(show.startsAt)>=Date.parse(`${startDate}T00:00:00Z`)&&Date.parse(show.startsAt)<=Date.parse(`${endDate}T23:59:59Z`));

  async function runSearch() {
    if(mode==='artist'&&!artist.trim()){setMessage(zh?'输入艺人名称。':'Enter an artist.');return;}
    if(mode==='trip'&&market==='ALL'){setMessage(zh?'选择一个地区。':'Choose a market.');return;}
    setSearching(true);setMessage('');
    const params=new URLSearchParams({startDateTime:`${startDate}T00:00:00.000Z`,endDateTime:`${endDate}T23:59:59.999Z`});
    if(mode==='artist'&&artist.trim())params.set('artist',artist.trim());
    if(market!=='ALL')params.set('countryCode',market);
    try{
      const response=await fetch(`/api/v1/discover?${params}`);
      const payload=await response.json() as DiscoveryPayload;
      if(!response.ok)throw new Error(payload.error??(zh?'暂时无法搜索。':'Search is unavailable.'));
      setLive(payload.events);setSearched(true);
      if(!payload.events.length)setMessage(zh?'暂时没有已公布场次。':'No published dates yet.');
    }catch(error){setMessage(error instanceof Error?error.message:(zh?'暂时无法搜索。':'Search is unavailable.'));}
    finally{setSearching(false);}
  }

  async function toggleSave(show:FinderShow){
    if(show.canonicalId){
      if(savedCatalog.has(show.canonicalId))return;
      const response=await fetch('/api/v1/plans',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({eventId:show.canonicalId})});
      if(response.ok)setSavedCatalog(current=>new Set(current).add(show.canonicalId!));
      return;
    }
    if(show.editorialId)toggleEditorialSavedShow(show.editorialId);
  }

  return (
    <div className={styles.finder}>
      <section className={styles.intro}>
        <div className={styles.introCopy}><span className={styles.eyebrow}>FIND A SHOW</span><h1>{zh?<>想见的人，<br/>下一站在哪？</>:<>WHERE<br/>NEXT?</>}</h1><p>{zh?'按艺人追整段巡演，或从旅行日期开始。':'Follow a tour by artist, or start with the dates of your next trip.'}</p></div>
        <div className={styles.introCollage} aria-hidden="true">
          {[editorialShows[1],editorialShows[0],editorialShows[5]].map((show)=><div className={styles.collageCard} style={{backgroundImage:`url("${show.image}")`}} key={show.id}><span><i>{show.artist}</i><i>{show.dateLabel}</i></span></div>)}
        </div>
      </section>

      <section className={styles.searchPanel}>
        <div className={styles.modeSwitch}>
          <button className={mode==='artist'?styles.active:''} type="button" onClick={()=>{setMode('artist');setSearched(false);}}>{zh?'按艺人':'BY ARTIST'}</button>
          <button className={mode==='trip'?styles.active:''} type="button" onClick={()=>{setMode('trip');setSearched(false);}}>{zh?'按行程':'BY TRIP'}</button>
        </div>
        <div className={styles.form}>
          <label className={styles.field}><span>{zh?'艺人':'ARTIST'}</span><input value={artist} onChange={event=>{setArtist(event.target.value);setSearched(false);}} onKeyDown={event=>{if(event.key==='Enter')void runSearch();}} placeholder="ITZY, IVE, BTS…" /></label>
          <label className={styles.field}><span>{zh?'地区':'MARKET'}</span><select value={market} onChange={event=>{setMarket(event.target.value as 'ALL'|MarketCode);setSearched(false);}}>{markets.map(item=><option value={item} key={item}>{item==='ALL'?(zh?'全部':'ALL'):item}</option>)}</select></label>
          <label className={styles.field}><span>{zh?'日期':'DATES'}</span><span className={styles.dates}><input type="date" value={startDate} onChange={event=>setStartDate(event.target.value)}/><i>—</i><input type="date" min={startDate} value={endDate} onChange={event=>setEndDate(event.target.value)}/></span></label>
          <button className={styles.submit} type="button" onClick={()=>void runSearch()} disabled={searching}>{searching?(zh?'搜索中…':'SEARCHING…'):(zh?'搜索演出':'SEARCH')}<span>↗</span></button>
        </div>
        <p className={styles.status} role="status">{message}</p>
      </section>

      <section className={styles.results}>
        <header className={styles.resultHead}><div><span>{searched?'LIVE RESULTS':'UPCOMING'}</span><h2>{searched?(zh?`${artist||market} 的场次`:`Shows for ${artist||market}`):(zh?'已经公布的现场':'Shows on the calendar')}</h2></div><div className={styles.marketChips}>{markets.slice(0,8).map(item=><button className={market===item?styles.active:''} type="button" onClick={()=>{setMarket(item);if(!searched)setSearched(false);}} key={item}>{item==='ALL'?(zh?'全部':'ALL'):item}</button>)}</div></header>
        <motion.div className={styles.grid} layout>
          {visible.map((show,index)=>{
            const saved=Boolean(show.canonicalId&&savedCatalog.has(show.canonicalId))||Boolean(show.editorialId&&savedEditorial.has(show.editorialId));
            const [fallbackA,fallbackB]=fallbackPalette(show.artist);
            return <motion.article className={styles.card} layout initial={{opacity:0,y:35}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{delay:Math.min(index*.05,.24),duration:.65,ease:[.16,1,.3,1]}} key={show.id}>
              <ShowLink show={show}><div className={styles.visual}>{show.image?<div className={styles.image} style={{backgroundImage:`url("${show.image}")`}} role="img" aria-label={`${show.artist} ${show.tour}`}/>:<div className={styles.imageFallback} style={{'--fallback-a':fallbackA,'--fallback-b':fallbackB} as React.CSSProperties} role="img" aria-label={show.artist}><strong>{show.artist}</strong><span>{show.market} · {show.dateLabel}</span></div>}<em>{show.status.toUpperCase()}</em><time>{show.dateLabel} · {new Date(show.startsAt).getUTCFullYear()}</time></div><div className={styles.copy}><span><strong>{show.artist}</strong><small>{show.city} · {show.venue}</small></span><i>{show.external?'↗':'→'}</i></div></ShowLink>
              <button className={`${styles.save} ${saved?styles.saved:''}`} type="button" onClick={()=>void toggleSave(show)} aria-label={saved?(zh?'已收藏':'Saved'):(zh?'收藏':'Save')}>{saved?'✓':'+'}</button>
            </motion.article>;
          })}
          {!visible.length?<div className={styles.empty}><h3>{zh?'暂时没有已公布场次。':'No published dates yet.'}</h3><p>{zh?'换一个地区或放宽日期范围。':'Try another market or widen the date range.'}</p></div>:null}
        </motion.div>
      </section>
    </div>
  );
}
