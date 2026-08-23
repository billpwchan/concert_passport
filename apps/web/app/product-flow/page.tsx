'use client';

import Link from 'next/link';
import { useState } from 'react';
import styles from './page.module.css';

type ScreenId = 'start' | 'artist' | 'event' | 'home' | 'after';

const screens: Array<{ id: ScreenId; label: string; detail: string }> = [
  { id: 'start', label: '第一次使用', detail: '关注一位艺人' },
  { id: 'artist', label: '艺人页', detail: '查看所有场次' },
  { id: 'event', label: '演出详情', detail: '判断是否想去' },
  { id: 'home', label: '再次打开', detail: '查看相关变化' },
  { id: 'after', label: '演出结束', detail: '进入 Passport' },
];

function ProductHeader({ active }: { active: 'home' | 'discover' | 'saved' | 'passport' }) {
  const items = [
    { id: 'home', label: '首页' },
    { id: 'discover', label: '找演出' },
    { id: 'saved', label: '想去' },
    { id: 'passport', label: 'Passport' },
  ] as const;
  return (
    <header className={styles.productHeader}>
      <strong>Concert Passport</strong>
      <nav>{items.map((item) => <span className={active === item.id ? styles.currentNav : ''} key={item.id}>{item.label}</span>)}</nav>
      <span className={styles.account}>Bill</span>
    </header>
  );
}
function Status({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'positive' | 'pending' }) {
  return <span className={`${styles.status} ${styles[tone]}`}>{children}</span>;
}

function StartScreen({ next }: { next: () => void }) {
  return (
    <div className={styles.productScreen}>
      <ProductHeader active="home" />
      <main className={styles.narrowMain}>
        <span className={styles.stepLabel}>开始使用</span>
        <h1>先关注你想看的艺人</h1>
        <p className={styles.lead}>新场次公布后，会出现在首页。你可以随时修改关注列表。</p>
        <label className={styles.searchBox}>
          <span>艺人</span>
          <input aria-label="搜索艺人" defaultValue="ITZY" />
          <button type="button">搜索</button>
        </label>
        <section className={styles.searchResult}>
          <div className={styles.artistInitial}>IT</div>
          <div><strong>ITZY</strong><span>组合 · 已收录 7 场未来演出</span></div>
          <button type="button" onClick={next}>关注</button>
        </section>
        <fieldset className={styles.marketChoice}>
          <legend>关注地区</legend>
          <label><input type="radio" name="market" defaultChecked /> 全部亚太</label>
          <label><input type="radio" name="market" /> 只选部分地区</label>
        </fieldset>
        <button className={styles.quietAction} type="button">暂时跳过，先浏览近期演出</button>
      </main>
    </div>
  );
}

function ArtistScreen({ openEvent }: { openEvent: () => void }) {
  const shows = [
    { date: '9 月 5 日', city: '台北', venue: '台北小巨蛋', state: '官方售票页已发布', tone: 'positive' as const },
    { date: '11 月 14 日', city: '曼谷', venue: 'IMPACT Arena', state: '官方活动页已发布', tone: 'neutral' as const },
    { date: '12 月 19 日', city: '新加坡', venue: '场馆待公布', state: '等待官方页面', tone: 'pending' as const },
  ];
  return (
    <div className={styles.productScreen}>
      <ProductHeader active="discover" />
      <main className={styles.wideMain}>
        <Link className={styles.back} href="#">← 搜索结果</Link>
        <section className={styles.artistHead}>
          <div className={styles.artistInitial}>IT</div>
          <div><span>艺人</span><h1>ITZY</h1><p>7 场未来演出 · 5 个亚太地区</p></div>
          <button type="button">已关注</button>
        </section>
        <div className={styles.sectionTitle}><div><h2>已公布场次</h2><p>按场馆当地时间排列</p></div><select aria-label="地区"><option>全部地区</option><option>中国台湾</option><option>泰国</option></select></div>
        <div className={styles.showList}>
          {shows.map((show, index) => (
            <button type="button" className={styles.showRow} onClick={index === 0 ? openEvent : undefined} key={show.city}>
              <time>{show.date}</time><span><strong>{show.city}</strong><small>{show.venue}</small></span><Status tone={show.tone}>{show.state}</Status><i>→</i>
            </button>
          ))}
        </div>
        <section className={styles.plainNote}><strong>没有看到你想去的地区？</strong><p>我们会继续检查 ITZY 在你关注地区的新场次。最近检查：今天 14:20。</p></section>
      </main>
    </div>
  );
}

function EventScreen({ save }: { save: () => void }) {
  return (
    <div className={styles.productScreen}>
      <ProductHeader active="discover" />
      <main className={styles.wideMain}>
        <Link className={styles.back} href="#">← ITZY 的全部场次</Link>
        <section className={styles.eventTitle}>
          <div><span>ITZY · 中国台湾</span><h1>ITZY 3RD WORLD TOUR<br />IN TAIPEI</h1></div>
          <button className={styles.primaryAction} type="button" onClick={save}>标记为想去</button>
        </section>
        <dl className={styles.eventFacts}>
          <div><dt>日期</dt><dd>2026 年 9 月 5 日</dd></div>
          <div><dt>时间</dt><dd>18:00 <small>场馆当地时间</small></dd></div>
          <div><dt>城市</dt><dd>台北</dd></div>
          <div><dt>场馆</dt><dd>台北小巨蛋</dd></div>
        </dl>
        <section className={styles.officialPanel}>
          <div><Status tone="positive">官方售票页已发布</Status><h2>tixCraft 拓元售票</h2><p>最近核验：今天 13:45</p></div>
          <a href="https://tixcraft.com/" target="_blank" rel="noreferrer">查看官方售票页 ↗</a>
        </section>
        <section className={styles.sourceBlock}><h2>这条信息来自哪里</h2><dl><div><dt>场次信息</dt><dd>tixCraft</dd></div><div><dt>官方页面</dt><dd>tixcraft.com</dd></div><div><dt>上次更新</dt><dd>今天 13:45</dd></div></dl></section>
      </main>
    </div>
  );
}

function HomeScreen({ after }: { after: () => void }) {
  return (
    <div className={styles.productScreen}>
      <ProductHeader active="home" />
      <main className={styles.wideMain}>
        <section className={styles.homeTitle}><span>首页</span><h1>下午好，Bill</h1></section>
        <section className={styles.updateSection}>
          <div className={styles.sectionTitle}><div><h2>与你有关的更新</h2><p>关注和想去的演出有变化时会出现在这里</p></div><strong>1</strong></div>
          <article className={styles.updateRow}>
            <time>今天 13:45</time>
            <div><strong>ITZY 台北场的官方售票页已发布</strong><span>9 月 5 日 · 台北小巨蛋</span></div>
            <a href="https://tixcraft.com/" target="_blank" rel="noreferrer">查看官方页面 ↗</a>
          </article>
        </section>
        <section className={styles.savedSection}>
          <div className={styles.sectionTitle}><div><h2>想去</h2><p>2 场未来演出</p></div><button type="button">查看全部</button></div>
          <div className={styles.savedGrid}>
            <article><time>5 天后</time><strong>LeeHi · 布里斯班</strong><span>8 月 28 日 19:00</span><Status tone="positive">官方售票页已发布</Status><button type="button" onClick={after}>查看</button></article>
            <article><time>9 月 5 日</time><strong>ITZY · 台北</strong><span>台北小巨蛋 · 18:00</span><Status tone="positive">官方售票页已发布</Status><button type="button">查看</button></article>
          </div>
        </section>
        <section className={styles.followingSection}><div className={styles.sectionTitle}><div><h2>关注的艺人</h2><p>3 位艺人</p></div></div><div className={styles.followingRows}><span><b>ITZY</b><small>7 场未来演出</small></span><span><b>Stray Kids</b><small>12 场未来演出</small></span><span><b>IVE</b><small>暂未公布新场次</small></span></div></section>
      </main>
    </div>
  );
}

function AfterScreen() {
  return (
    <div className={styles.productScreen}>
      <ProductHeader active="saved" />
      <main className={styles.wideMain}>
        <section className={styles.afterPrompt}>
          <span>已结束的演出</span>
          <h1>你去过这场吗？</h1>
          <div className={styles.afterEvent}><div><strong>LeeHi · Brisbane</strong><span>2026 年 8 月 28 日 · Brisbane Convention & Exhibition Centre</span></div><Status>已保存</Status></div>
          <div className={styles.afterActions}><button className={styles.primaryAction} type="button">去过</button><button type="button">没有去</button><button className={styles.quietAction} type="button">稍后回答</button></div>
        </section>
        <section className={styles.prefillPreview}><span>选择“去过”后</span><h2>已知信息会直接加入 Passport</h2><dl><div><dt>艺人</dt><dd>LeeHi</dd></div><div><dt>日期</dt><dd>2026 年 8 月 28 日</dd></div><div><dt>城市</dt><dd>布里斯班</dd></div><div><dt>场馆</dt><dd>Brisbane Convention & Exhibition Centre</dd></div></dl><p>照片、同行、座位和备注以后再决定是否加入，不影响保存记录。</p></section>
      </main>
    </div>
  );
}

export default function ProductFlowPage() {
  const [active, setActive] = useState<ScreenId>('start');
  const go = (screen: ScreenId) => setActive(screen);
  return (
    <div className={styles.reviewShell}>
      <aside className={styles.reviewRail}>
        <div><strong>产品动线评审</strong><p>只讨论功能、顺序和文字。暂不讨论视觉风格。</p></div>
        <ol>{screens.map((screen, index) => <li key={screen.id}><button className={active === screen.id ? styles.activeStep : ''} type="button" onClick={() => go(screen.id)}><span>{String(index + 1).padStart(2, '0')}</span><strong>{screen.label}</strong><small>{screen.detail}</small></button></li>)}</ol>
        <div className={styles.truthLegend}><span><i className={styles.exists} />现有能力</span><span><i className={styles.missing} />需要补齐</span></div>
        <Link href="/concept-lab">查看已否决的视觉稿</Link>
      </aside>
      <section className={styles.canvas}>
        <header className={styles.flowSummary}><span>关注艺人</span><i>→</i><span>找到场次</span><i>→</i><span>标记想去</span><i>→</i><span>查看变化</span><i>→</i><span>加入 Passport</span></header>
        <div className={styles.frame}>
          {active === 'start' ? <StartScreen next={() => go('artist')} /> : null}
          {active === 'artist' ? <ArtistScreen openEvent={() => go('event')} /> : null}
          {active === 'event' ? <EventScreen save={() => go('home')} /> : null}
          {active === 'home' ? <HomeScreen after={() => go('after')} /> : null}
          {active === 'after' ? <AfterScreen /> : null}
        </div>
      </section>
    </div>
  );
}
