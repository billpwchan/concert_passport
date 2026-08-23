'use client';

import { useState } from 'react';
import Link from 'next/link';
import styles from './page.module.css';

type Direction = 'heartbeat' | 'kit' | 'diary';

const directions: Array<{ id: Direction; label: string; note: string }> = [
  { id: 'heartbeat', label: '01 心动倒数', note: '首页属于我的下一场' },
  { id: 'kit', label: '02 应援工具包', note: '准备本身也有参与感' },
  { id: 'diary', label: '03 巡演日记', note: '计划会自动长成回忆' },
];

const leeHiImage = 'https://concert-passport.52-198-144-26.sslip.io/api/v1/events/ticketmaster-discovery%3A1AvGZ_aGkBe13Xn/image';
const strayKidsImage = 'https://concert-passport.52-198-144-26.sslip.io/api/v1/events/predicthq%3AbP6eXbhZoHNvLPaauc/image';
const itzyImage = 'https://concert-passport.52-198-144-26.sslip.io/api/v1/events/predicthq%3AfbkM4SPjrC3jpdeMoR/image';

function LabTopbar({ active, onChange }: { active: Direction; onChange: (direction: Direction) => void }) {
  return (
    <header className={styles.labTopbar}>
      <div className={styles.labBrand}>
        <span>CP / CONCEPT LAB</span>
        <strong>不是换皮，是三种产品关系</strong>
      </div>
      <nav aria-label="概念方向">
        {directions.map((direction) => (
          <button
            className={active === direction.id ? styles.activeTab : undefined}
            key={direction.id}
            onClick={() => onChange(direction.id)}
            type="button"
          >
            <strong>{direction.label}</strong>
            <small>{direction.note}</small>
          </button>
        ))}
      </nav>
      <Link href="/">返回现有首页</Link>
    </header>
  );
}

function HeartbeatConcept() {
  return (
    <main className={`${styles.concept} ${styles.heartbeat}`}>
      <header className={styles.productBar}>
        <a className={styles.softWordmark} href="#top" aria-label="Concert Passport">concert<br />passport<span>♥︎</span></a>
        <nav><a href="#journey">我的旅程</a><a href="#artists">我的艺人</a><a href="#memory">小护照</a></nav>
        <button type="button">小铃铛 · 2</button>
      </header>

      <section className={styles.heartbeatHero} id="top">
        <div className={styles.heartbeatCopy}>
          <span className={styles.loveNote}>你的下一次现场</span>
          <h1>离见到 LeeHi<br />还有 <em>5 天</em></h1>
          <p>布里斯班 · 8 月 28 日 19:00<br />你已经走完这段旅程的 60%</p>
          <div className={styles.dayAction}>
            <span>今天只做一件事</span>
            <strong>确认取票姓名和证件一致</strong>
            <small>来自 Ticketmaster AU · 3 小时前确认</small>
            <button type="button">我准备好了 <i>→</i></button>
          </div>
        </div>
        <div className={styles.heartbeatVisual}>
          <div className={styles.heartbeatPhoto} style={{ backgroundImage: `url(${leeHiImage})` }} />
          <div className={styles.softSticker}><span>01</span><strong>第一次<br />去布里斯班见她</strong></div>
          <div className={styles.friendBubble}><i>M</i><i>Y</i><span>和 Mina、Yuki 一起</span></div>
          <div className={styles.heartRoute}><span>SIN</span><i>····· ♥︎ ·····</i><span>BNE</span></div>
        </div>
      </section>

      <section className={styles.heartbeatFeed} id="journey">
        <header><div><span>这段等待也值得被记住</span><h2>你的旅程，正在慢慢长大。</h2></div><a href="#all">展开全部 →</a></header>
        <div className={styles.memoryStrip}>
          <article className={styles.memoryProgress}><span>准备度</span><strong>3 / 5</strong><div><i /><i /><i /><i /><i /></div><p>票、酒店和同行已经确认。下一步是准备取票证件。</p></article>
          <article className={styles.memoryPhoto} style={{ backgroundImage: `url(${strayKidsImage})` }}><span>下一场也在等你</span><strong>Stray Kids · 东京</strong><small>8 月 29 日</small></article>
          <article className={styles.futureMemory}><span>这页会在散场后亮起来</span><div className={styles.emptyPolaroid}>你的照片</div><strong>LEEHI · BNE · 2026</strong><p>路线、同行、照片和这一晚说过的话都会留在这里。</p></article>
        </div>
      </section>
    </main>
  );
}

function KitConcept() {
  return (
    <main className={`${styles.concept} ${styles.kit}`}>
      <header className={styles.kitBar}>
        <a href="#kit-top" className={styles.kitLogo}>CP<span>★</span></a>
        <nav><a href="#next">NOW</a><a href="#plan">KIT</a><a href="#map">MAP</a><a href="#archive">ARCHIVE</a></nav>
        <button type="button">BILL’S KIT</button>
      </header>

      <section className={styles.kitHero} id="kit-top">
        <div className={styles.kitHeadline}>
          <span>LEEHI / BRISBANE / AUG 28</span>
          <h1>READY<br />TO GO?</h1>
          <p>不是倒数焦虑。<br />是把每一步都准备好。</p>
        </div>
        <div className={styles.ticketObject}>
          <div className={styles.ticketArt} style={{ backgroundImage: `url(${leeHiImage})` }}><span>05 DAYS</span></div>
          <div className={styles.ticketInfo}>
            <small>YOUR NEXT SHOW</small>
            <strong>LEEHI</strong>
            <p>BRISBANE CONVENTION<br />& EXHIBITION CENTRE</p>
            <dl><div><dt>DOORS</dt><dd>18:00</dd></div><div><dt>SHOW</dt><dd>19:00</dd></div><div><dt>LOCAL</dt><dd>AEST</dd></div></dl>
            <div className={styles.fakeBarcode} aria-hidden="true" />
          </div>
        </div>
        <div className={styles.readinessDial}><span>YOUR KIT</span><strong>60<small>%</small></strong><p>3 件已搞定<br />2 件等你确认</p></div>
      </section>

      <section className={styles.kitBoard} id="plan">
        <article className={styles.missionCard}>
          <span>MISSION 04 / TODAY</span><h2>取票姓名<br />对得上证件吗？</h2><p>这一步确认后，你的取票路径就完整了。</p><button type="button">CHECK IT OFF <i>→</i></button><small>TM AU · VERIFIED 3H AGO</small>
        </article>
        <article className={styles.squadCard}>
          <span>THE SQUAD</span><div><i>BI</i><i>MI</i><i>YU</i></div><h2>3 PEOPLE<br />1 PLAN</h2><ul><li><b>Bill</b><span>保管订单</span><em>DONE</em></li><li><b>Mina</b><span>确认酒店</span><em>DONE</em></li><li><b>Yuki</b><span>查返程车</span><em>TODO</em></li></ul>
        </article>
        <article className={styles.nextDropCard} style={{ backgroundImage: `url(${itzyImage})` }}>
          <span>NEXT DROP</span><strong>ITZY<br />TAIPEI</strong><p>SEP 05 · 18:00</p><button type="button">+ WATCH THIS SHOW</button>
        </article>
      </section>
    </main>
  );
}

function DiaryConcept() {
  return (
    <main className={`${styles.concept} ${styles.diary}`}>
      <header className={styles.diaryBar}>
        <a href="#diary-top"><span>Concert</span><strong>Passport</strong></a>
        <p>Bill 的现场手记 · 2026</p>
        <nav><a href="#chapter">这一场</a><a href="#journeys">所有旅程</a><a href="#memories">回忆</a></nav>
      </header>

      <section className={styles.diaryHero} id="diary-top">
        <div className={styles.chapterIntro}>
          <span>CHAPTER 01 · AUGUST 2026</span>
          <h1>这次去<br />布里斯班见她。</h1>
          <p>从新加坡出发，和 Mina、Yuki 一起。<br />这是我的第一场 LeeHi，也是今年第 4 次去现场。</p>
          <div className={styles.diaryAction}><span>出发前还差一件事</span><strong>确认取票姓名</strong><button type="button">打开准备页 →</button></div>
        </div>
        <div className={styles.diaryCollage}>
          <div className={styles.diaryPhoto} style={{ backgroundImage: `url(${leeHiImage})` }}><span>LEEHI · 808 HI</span></div>
          <div className={styles.redStamp}><span>LIVE<br />MEMORY</span><strong>BNE<br />28·08</strong></div>
          <div className={styles.diaryRoute}><small>本次路线</small><strong>SIN</strong><i>✦</i><strong>BNE</strong><p>6,140 km · 7h 35m</p></div>
          <p className={styles.sideNote}>“等待现场的每一天，<br />后来也会成为故事。”</p>
        </div>
      </section>

      <section className={styles.diaryTimeline} id="chapter">
        <header><span>这段旅程正在发生</span><h2>从看到消息，到真正抵达。</h2></header>
        <ol>
          <li className={styles.pastStep}><time>08.12</time><div><span>看到消息</span><strong>Brisbane 加场确认</strong><p>来自官方票务页。当天和 Mina 决定一起去。</p></div><em>已珍藏</em></li>
          <li className={styles.pastStep}><time>08.15</time><div><span>我们的计划</span><strong>三个人都订好住宿了</strong><p>South Brisbane · 距场馆 8 分钟</p></div><em>已完成</em></li>
          <li className={styles.todayStep}><time>今天</time><div><span>下一页</span><strong>确认取票姓名和证件</strong><p>Ticketmaster AU · 3 小时前确认</p><button type="button">完成这一页 →</button></div><em>进行中</em></li>
          <li><time>08.28</time><div><span>等待发生</span><strong>LEEHI · BRISBANE</strong><p>19:00 · 当地时间</p></div><em>5 天后</em></li>
          <li className={styles.futureStep}><time>以后</time><div><span>散场后的这一页</span><strong>照片、歌单和那晚想说的话</strong><p>到时候再慢慢写，不着急。</p></div><em>留白</em></li>
        </ol>
      </section>
    </main>
  );
}

export default function ConceptLabPage() {
  const [active, setActive] = useState<Direction>('heartbeat');
  return (
    <div className={styles.labShell}>
      <LabTopbar active={active} onChange={setActive} />
      {active === 'heartbeat' ? <HeartbeatConcept /> : null}
      {active === 'kit' ? <KitConcept /> : null}
      {active === 'diary' ? <DiaryConcept /> : null}
    </div>
  );
}
