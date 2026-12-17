import { useState } from "react";
import Icon from "./Icon.jsx";
import { A, ButtonLink } from "./Layout.jsx";

function ScanPreview() {
  return <div className="scan-shell">
      <div className="browser-bar"><span /><span /><span /><div>phishguard.co.za/app/scanner</div></div>
      <div className="scan-app">
        <aside>
          <div className="mini-logo"><Icon name="shield" size={16} /></div>
          <span className="active"><Icon name="search" size={17} /></span>
          <span><Icon name="history" size={17} /></span>
          <span><Icon name="file" size={17} /></span>
        </aside>
        <div className="scan-main">
          <div className="scan-title"><div><small>EMAIL ANALYSIS</small><h3>Reviewing message</h3></div><span className="status-dot">Scan complete</span></div>
          <div className="email-preview">
            <div className="sender-avatar">NS</div>
            <div><strong>National Security Desk</strong><p>security-update@netbank-verify.co</p></div>
            <time>09:42</time>
          </div>
          <div className="email-body"><strong>Urgent: Confirm your account</strong><p>We noticed unusual activity. Verify your information within 24 hours to avoid account suspension.</p><span>secure-netbank-verify.co/login</span></div>
          <div className="analysis-progress"><div><span>Analysis complete</span><strong>100%</strong></div><i /></div>
          <div className="threat-card">
            <div className="risk-score"><span>82</span><small>/100<br />RISK SCORE</small></div>
            <div><small>THREAT ASSESSMENT</small><h4><Icon name="warning" size={18} />Potential phishing detected</h4><p>3 suspicious indicators identified</p></div>
          </div>
          <div className="indicators"><span><i>!</i>Sender domain mismatch</span><span><i>!</i>Urgent language</span><span><i>!</i>Suspicious destination</span></div>
        </div>
      </div>
    </div>;
}
const audiences = [
  { icon: "user", title: "Individual protection", text: "Protect yourself from suspicious emails, fraudulent links, SMS scams and other online threats." },
  { icon: "building", title: "Business protection", text: "Give your employees tools to identify suspicious communications before they become costly mistakes." },
  { icon: "school", title: "Education protection", text: "Help schools improve cybersecurity awareness and protect their staff against phishing threats." }
];
const features = [
  { icon: "email", title: "Email analysis", text: "Submit suspicious emails for analysis. PhishGuard examines the content and highlights potential phishing indicators.", tag: "Headers \xB7 links \xB7 language" },
  { icon: "link", title: "URL scanning", text: "Investigate potentially malicious destinations before you visit an unfamiliar website.", tag: "Domain \xB7 redirect \xB7 reputation" },
  { icon: "message", title: "Message analysis", text: "Identify suspicious SMS, WhatsApp messages and other text-based social engineering scams.", tag: "Intent \xB7 urgency \xB7 requests" },
  { icon: "file", title: "Clear threat reports", text: "Understand why content was classified as suspicious and get practical next-step recommendations.", tag: "Plain-language guidance" },
  { icon: "history", title: "Scan history", text: "Registered users can revisit previous scans, results and recommended actions whenever needed.", tag: "Organised \xB7 searchable" },
  { icon: "people", title: "Organisation management", text: "Manage employee access and review organisation-wide scanning activity from one place.", tag: "Teams \xB7 activity \xB7 access" }
];
function FeatureCard({ item, index }) {
  return <article className={`feature-card feature-${index + 1}`}>
      <div className="feature-icon"><Icon name={item.icon} size={22} /></div>
      <h3>{item.title}</h3><p>{item.text}</p><span className="feature-tag">{item.tag}</span>
      {index < 3 && <div className="feature-visual">
        {index === 0 && <><span className="line long" /><span className="line" /><span className="line short" /><div className="scan-pill"><Icon name="shield" size={13} /> Checking 4 indicators</div></>}
        {index === 1 && <><div className="url-bar"><Icon name="link" size={13} /> https://offer-check.co.za</div><div className="url-state"><span />Inspecting destination...</div></>}
        {index === 2 && <><div className="chat-bubble">Your parcel is waiting. Pay R12.50 to release it now.</div><div className="flag"><Icon name="warning" size={13} /> Urgent payment request</div></>}
      </div>}
    </article>;
}
function OrganisationPreview() {
  return <div className="org-window">
      <div className="org-top"><div><span className="logo-mark small"><Icon name="shield" size={16} /></span><strong>PhishGuard</strong></div><span className="org-user">KM</span></div>
      <div className="org-body">
        <div className="org-heading"><div><small>ORGANISATION</small><h3>Cape Learning Group</h3></div><button>Manage employees</button></div>
        <div className="metric-grid">
          <div><span><Icon name="people" size={16} /></span><small>Registered employees</small><strong>24</strong><em>3 invited</em></div>
          <div><span><Icon name="search" size={16} /></span><small>Total scans</small><strong>186</strong><em>This month</em></div>
          <div className="alert-metric"><span><Icon name="warning" size={16} /></span><small>Suspicious detected</small><strong>17</strong><em>9.1% of scans</em></div>
        </div>
        <div className="activity-panel">
          <div className="activity-head"><strong>Recent scanning activity</strong><span>View all</span></div>
          {[["Email analysis", "Potential phishing", "2 min ago"], ["URL scan", "No clear threat", "18 min ago"], ["Message analysis", "Suspicious", "1 hr ago"]].map((row, i) => <div className="activity-row" key={row[2]}><i className={i === 1 ? "safe" : ""}><Icon name={i === 0 ? "email" : i === 1 ? "link" : "message"} size={15} /></i><span><strong>{row[0]}</strong><small>Submitted by employee</small></span><em className={i === 1 ? "safe-text" : ""}>{row[1]}</em><time>{row[2]}</time></div>)}
        </div>
      </div>
    </div>;
}
export function ProductDemo() {
  const [analysing, setAnalysing] = useState(false);
  const [done, setDone] = useState(false);
  const analyse = () => {
    if (analysing) return;
    setDone(false);
    setAnalysing(true);
    window.setTimeout(() => {
      setAnalysing(false);
      setDone(true);
    }, 1400);
  };
  return <section className="section demo-section" id="demo">
      <div className="container">
        <div className="section-heading centered"><span className="eyebrow">PRODUCT DEMO</span><h2>See how PhishGuard works.</h2><p>Explore a simulated analysis of a fictional suspicious email. No real security scan is performed in this demonstration.</p></div>
        <div className="demo-frame">
          <div className="demo-email">
            <div className="demo-label">DEMO EMAIL</div>
            <div className="mail-toolbar"><span>←</span><strong>Inbox</strong><span>•••</span></div>
            <h3>Action required: Verify your account today</h3>
            <div className="mail-sender"><div>SB</div><span><strong>SecureBank Support</strong><small>account-team@securebank-help.net</small></span><time>10:14</time></div>
            <div className="mail-copy"><p>Dear customer,</p><p>We detected unusual activity on your account. You must verify your details within <strong>24 hours</strong> to prevent immediate suspension.</p><A href="/how-it-works#demo" onClick={(e) => e.preventDefault()}>Verify my account now</A><p>To confirm your identity, you will need your account number, password and mobile PIN.</p><p>Security Team<br />SecureBank</p></div>
            <button className="analyse-button" onClick={analyse} disabled={analysing}>{analysing ? <><span className="spinner" />Analysing example...</> : <><Icon name="spark" size={18} />{done ? "Analyse Again" : "Analyse Example"}</>}</button>
          </div>
          <div className={`demo-report ${done ? "revealed" : ""}`}>
            {!done && !analysing && <div className="report-empty"><div><Icon name="shield" size={35} /></div><h3>Analysis ready when you are</h3><p>Select “Analyse Example” to see how PhishGuard explains a potential threat.</p></div>}
            {analysing && <div className="report-empty"><div className="scan-loader"><Icon name="search" size={28} /></div><h3>Examining the message</h3><p>Reviewing sender, language, links and information requests...</p><div className="loading-bar"><i /></div></div>}
            {done && <div className="report-result">
              <div className="report-top"><span>SIMULATED REPORT</span><em>Analysis complete</em></div>
              <div className="result-summary"><div className="score-ring"><strong>91</strong><small>/100</small></div><div><small>THREAT CLASSIFICATION</small><h3>Highly suspicious</h3><p>This message shows several common signs of phishing.</p></div></div>
              <div className="detected"><strong>Detected indicators</strong>
                {["Sender domain does not match the claimed bank", "Uses urgency and threatens account suspension", "Requests password and mobile PIN", "Link destination appears unrelated to sender"].map((x) => <div key={x}><Icon name="warning" size={15} /><span>{x}</span></div>)}
              </div>
              <div className="recommendation"><Icon name="shield" size={20} /><span><strong>Recommended action</strong>Do not click the link or share personal information. Contact your bank through its official channel.</span></div>
            </div>}
          </div>
        </div>
      </div>
    </section>;
}
const plans = [
  { type: "INDIVIDUAL", name: "Free", subtitle: "For occasional peace of mind", price: "R0", suffix: "No card required", items: ["5 scans every month", "Email, link and message analysis", "Clear threat reports", "Personal scan history"], cta: "Start for free", href: "/signup" },
  { type: "INDIVIDUAL", name: "Personal", subtitle: "For everyday protection", price: "R50", suffix: "per month", items: ["Much higher monthly scan allowance", "Email, link and message analysis", "Full threat reports with explanations", "Complete scan history"], cta: "Get Personal", href: "/signup?plan=personal", featured: true },
  { type: "BUSINESS", name: "Small Business", subtitle: "Practical security for growing teams", price: "Custom", suffix: "Based on your team size", items: ["Multiple employee accounts", "Organisation dashboard", "Shared scanning allowance", "Organisation-wide statistics", "Threat reporting & management"], cta: "Request business access", href: "/contact?topic=business" },
  { type: "EDUCATION", name: "Education", subtitle: "Flexible protection for schools", price: "Let's talk", suffix: "Custom organisational pricing", items: ["Designed for educational institutions", "Flexible employee account limits", "Organisation dashboard", "Security activity reporting", "Support for staff onboarding"], cta: "Talk to our team", href: "/contact?topic=education" }
];
const faqs = [
  ["What is PhishGuard?", "PhishGuard is an accessible cybersecurity platform that helps individuals and organisations assess suspicious emails, links and messages for common indicators of phishing."],
  ["How does phishing detection work?", "PhishGuard examines signals such as sender details, destination links, urgency, unusual requests and other suspicious patterns, then presents those findings in a clear report."],
  ["Can I scan suspicious WhatsApp messages?", "Yes. You can paste the text from a suspicious WhatsApp or SMS message into the message analysis tool. Avoid including sensitive personal information."],
  ["Can I analyse suspicious emails?", "Yes. Email analysis is a core PhishGuard feature and is designed to highlight suspicious senders, links, language and requests."],
  ["Is PhishGuard suitable for schools?", "Yes. The education offering is intended to help teachers, administrative staff and management build safer habits and assess suspicious communications."],
  ["Can businesses manage multiple employee accounts?", "Yes. Business plans are designed to include employee access, shared activity visibility and organisation-level account management."],
  ["Is there a free plan, and what does Personal cost?", "Yes. Free includes 5 scans every month with no card required. Personal is R50 per month and gives you a much higher monthly allowance. Business and education pricing depends on the size of your team."],
  ["Does PhishGuard guarantee that every phishing attack will be detected?", "No. No detection system can guarantee that it will identify every threat. PhishGuard is a decision-support tool and should be used alongside good security practices and careful judgement."]
];
export function FAQ() {
  const [open, setOpen] = useState(0);
  return <section className="section faq-section" id="faq"><div className="container faq-layout">
    <div className="section-heading"><span className="eyebrow">FREQUENTLY ASKED QUESTIONS</span><h2>Questions, answered clearly.</h2><p>Learn more about how PhishGuard helps you make safer decisions online.</p><A href="/contact">Still have questions? Contact us <Icon name="arrow" size={16} /></A></div>
    <div className="accordion">{faqs.map(([q, a], i) => <div className={`faq-item ${open === i ? "open" : ""}`} key={q}><button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}><span>{q}</span><Icon name="chevron" size={19} /></button><div className="faq-answer"><p>{a}</p></div></div>)}</div>
  </div></section>;
}
export function Hero() {
  return (
        <section className="hero" id="home">
          <div className="hero-glow" />
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="hero-kicker"><Icon name="shield" size={15} /> Cybersecurity made accessible to everyone</div>
              <h1>Stay one step ahead of <span>phishing.</span></h1>
              <p>Protect yourself, your employees and your organisation against phishing emails, malicious links and online scams with accessible, intelligent security tools.</p>
              <div className="hero-actions"><ButtonLink href="/signup">Get Started</ButtonLink><ButtonLink href="/features" secondary>Explore Features</ButtonLink></div>
              <div className="hero-trust"><span><Icon name="check" size={14} /> Clear, actionable reports</span><span><Icon name="check" size={14} /> Built for people, not experts</span></div>
            </div>
            <div className="hero-visual"><div className="visual-chip chip-one"><Icon name="shield" size={16} /><span><strong>4-point analysis</strong>Links, sender, intent & language</span></div><ScanPreview /><div className="visual-chip chip-two"><span className="pulse" /><span><strong>Protection that explains itself</strong>No technical jargon</span></div></div>
          </div>
        </section>
  );
}

export function AudienceSection() {
  return (
        <section className="section audience-section">
          <div className="container"><div className="section-heading split"><div><span className="eyebrow">PROTECTION FOR EVERYDAY LIFE</span><h2>Online threats are evolving.<br />Your protection should too.</h2></div><p>Phishing attacks can target anyone—from an individual checking a message to an entire organisation. PhishGuard makes it easier to pause, check and understand before you act.</p></div>
            <div className="audience-grid">{audiences.map((item, i) => <article className="audience-card" key={item.title}><span className="card-number">0{i + 1}</span><div className="audience-icon"><Icon name={item.icon} size={24} /></div><h3>{item.title}</h3><p>{item.text}</p><A href={i === 0 ? "/features" : "/#solutions"}>Learn more <Icon name="arrow" size={16} /></A></article>)}</div>
          </div>
        </section>
  );
}

export function FeaturesSection() {
  return (
        <section className="section features-section" id="features">
          <div className="container"><div className="section-heading centered"><span className="eyebrow">THE PHISHGUARD TOOLKIT</span><h2>Everything you need to identify<br />suspicious communications.</h2><p>Practical tools that help you investigate uncertainty and understand the warning signs—without needing to be a security expert.</p></div><div className="features-grid">{features.map((item, i) => <FeatureCard key={item.title} item={item} index={i} />)}</div></div>
        </section>
  );
}

export function HowSection() {
  return (
        <section className="section how-section" id="how">
          <div className="container"><div className="section-heading centered"><span className="eyebrow">HOW IT WORKS</span><h2>Protection in three simple steps.</h2><p>From uncertainty to a clearer next step in moments.</p></div>
            <div className="steps">{[
    ["Submit", "Paste a suspicious link, email or message into PhishGuard.", "file"],
    ["Analyse", "Our tools examine the content and look for indicators of potential threats.", "search"],
    ["Understand", "Receive a clear security assessment with recommendations on what to do next.", "eye"]
  ].map(([title, text, icon], i) => <article className="step" key={title}><div className="step-top"><span>0{i + 1}</span><div><Icon name={icon} size={25} /></div></div><h3>{title}</h3><p>{text}</p>{i < 2 && <i className="connector"><Icon name="arrow" size={18} /></i>}</article>)}</div>
            <div className="how-note"><Icon name="spark" size={18} /><span><strong>Designed for clarity.</strong> Every report turns technical signals into straightforward guidance you can act on.</span></div>
          </div>
        </section>
  );
}

export function SolutionsSection() {
  return (
        <section className="section solutions-section" id="solutions">
          <div className="container"><div className="solutions-intro"><div className="section-heading"><span className="eyebrow">FOR TEAMS & ORGANISATIONS</span><h2>Better protection for the people behind your organisation.</h2><p>Cybersecurity shouldn't be reserved for large corporations. PhishGuard gives smaller organisations practical, affordable tools to help identify phishing threats.</p><ButtonLink href="/contact?topic=business">Explore Business Protection</ButtonLink></div><OrganisationPreview /></div>
            <div className="industry-grid">{[
    ["Schools & education", "Help teachers, administrative employees and management identify suspicious communications.", "school"],
    ["Small businesses", "Give your team accessible analysis tools without the complexity of enterprise platforms.", "building"],
    ["Professional services", "Support accounting firms, medical practices, law firms and other small organisations.", "people"]
  ].map(([title, text, icon]) => <article key={title}><div><Icon name={icon} size={21} /></div><span><small>BUILT FOR</small><h3>{title}</h3><p>{text}</p></span></article>)}</div>
          </div>
        </section>
  );
}
export function PricingSection() {
  return (
        <section className="section pricing-section" id="pricing"><div className="container"><div className="section-heading centered"><span className="eyebrow">SIMPLE & TRANSPARENT</span><h2>Simple protection. Transparent pricing.</h2><p>Start with the essentials, then choose the protection that fits you or your organisation. Start free with 5 scans a month, or upgrade to Personal for R50 a month. Business and education pricing depends on your team.</p></div>
          <div className="pricing-label"><span>FOR YOU</span><i /><span>FOR YOUR ORGANISATION</span></div>
          <div className="plans-grid">{plans.map((plan, i) => <article className={`plan-card ${plan.featured ? "featured" : ""}`} key={plan.name}>{plan.featured && <div className="popular">MOST POPULAR</div>}<div className="plan-type">{plan.type}</div><h3>{plan.name}</h3><p>{plan.subtitle}</p><div className="plan-price">{plan.price === "R0" && <small>FROM</small>}<strong>{plan.price}</strong><span>{plan.suffix}</span></div><ul>{plan.items.map((item) => <li key={item}><Icon name="check" size={15} />{item}</li>)}</ul><A className={`button ${i !== 1 ? "button-secondary" : ""}`} href={plan.href}>{plan.cta}<Icon name="arrow" size={16} /></A></article>)}</div>
          <p className="pricing-note">Need something different? <A href="/contact?topic=business">Talk to us about your organisation's needs.</A></p>
        </div></section>
  );
}
export function AboutSection() {
  return (
        <section className="section about-section" id="about"><div className="container about-grid"><div className="about-visual"><div className="mission-card"><span className="mission-mark"><Icon name="shield" size={38} /></span><small>OUR MISSION</small><blockquote>“Make identifying potential phishing threats simpler, clearer and more accessible.”</blockquote><div className="mission-lines"><span /><span /><span /></div></div><div className="sa-tag"><Icon name="globe" size={18} /><span><strong>Built with South Africa in mind</strong>Designed to protect communities, wherever they are.</span></div></div><div className="section-heading"><span className="eyebrow">ABOUT PHISHGUARD</span><h2>Making cybersecurity accessible.</h2><p>PhishGuard was created around a simple idea: everyone deserves access to tools that help them navigate the internet more safely.</p><p>From individuals receiving suspicious messages to small organisations managing employee security, we want to make identifying potential phishing threats simpler, clearer and more accessible.</p><div className="about-values"><span><Icon name="check" size={16} /><strong>Clarity over complexity</strong></span><span><Icon name="check" size={16} /><strong>Access over exclusivity</strong></span><span><Icon name="check" size={16} /><strong>Guidance over fear</strong></span></div></div></div></section>
  );
}
export function FinalCta() {
  return (
        <section className="final-cta"><div className="cta-pattern" /><div className="container"><div><span className="eyebrow light">TAKE THE NEXT STEP</span><h2>Don't let phishing<br />catch you off guard.</h2></div><div><p>Take a smarter approach to online security with PhishGuard.</p><div className="cta-buttons"><ButtonLink href="/signup" light>Get Started</ButtonLink><A href="/#solutions">Explore Business Protection <Icon name="arrow" size={17} /></A></div></div></div></section>
  );
}
