import { usePageTitle } from "../lib/usePageTitle.js";
import { A } from "./Layout.jsx";

const UPDATED = "5 December 2026";

function LegalShell({ title, intro, children }) {
  return (
    <div className="page-offset">
      <section className="section legal-section">
        <div className="container legal">
          <span className="eyebrow">LEGAL</span>
          <h1>{title}</h1>
          <p className="legal-meta">Last updated {UPDATED}</p>
          <p className="legal-draft" role="note">
            <strong>Draft for review.</strong> This text describes how PhishGuard actually works today. It should be
            reviewed by a legal professional, and the business name and registration details added, before launch.
          </p>
          <p>{intro}</p>
          {children}
        </div>
      </section>
    </div>
  );
}

export function PrivacyPage() {
  usePageTitle("Privacy policy");
  return (
    <LegalShell
      title="Privacy policy"
      intro="PhishGuard helps you judge whether a message, link or email looks like phishing. We try to keep as little of your information as possible. This page explains what we keep, why, and how you can remove it."
    >
      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your name, email address and a securely hashed password. Optionally, a job title.</li>
        <li><strong>Your scan results:</strong> the type of scan, the date, the risk score and verdict, the reasons we found, and our recommendations.</li>
        <li><strong>A short preview</strong> so you can recognise a past scan: up to 80 characters of a message or email subject, or the address of a link without its query string. Long number sequences (such as codes and account numbers) are masked.</li>
        <li><strong>Usage counts</strong> so we can apply your monthly scan allowance.</li>
        <li><strong>Security events</strong> such as sign-ins and password changes, kept for 12 months to help protect your account.</li>
        <li><strong>Messages you send us</strong> through the contact form, kept for 12 months.</li>
      </ul>

      <h2>What we do not keep</h2>
      <ul>
        <li>The full text of the messages and emails you paste is analysed in memory and is <strong>not stored</strong>.</li>
        <li>We never open the links you paste.</li>
        <li>In saved results, email addresses are reduced to their domain and links are saved without query strings.</li>
      </ul>

      <h2>How long we keep it</h2>
      <ul>
        <li>Scan previews are removed automatically after 90 days. Scan results stay until you delete them.</li>
        <li>Security events and contact messages are removed after 12 months.</li>
        <li>If you turn on <em>Private mode</em> in Settings, no preview is saved for new scans. We still record the result and score so your allowance is counted correctly.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <p>
        You can delete individual scans, or your whole history, from the History and Settings pages. You can delete
        your account in Settings, which permanently erases your profile and personal scans. To ask for a copy of your
        information or to raise a privacy concern, <A href="/contact">contact us</A>. You may also complain to the
        Information Regulator of South Africa.
      </p>

      <h2>Who processes your data</h2>
      <p>
        We use Supabase (authentication and database, hosted in London) and Vercel (website hosting). They process
        data on our behalf under their own security and privacy commitments. Because these providers operate outside
        South Africa, your information is transferred across borders.
      </p>

      <h2>Cookies and similar storage</h2>
      <p>We use only what is needed to keep you signed in and remember your settings. We do not use advertising or tracking cookies.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a meaningful way, we will update the date above and tell signed-in users.</p>
    </LegalShell>
  );
}

export function TermsPage() {
  usePageTitle("Terms of service");
  return (
    <LegalShell
      title="Terms of service"
      intro="By creating an account or using PhishGuard you agree to these terms. Please read them with our privacy policy."
    >
      <h2>What PhishGuard is</h2>
      <p>
        PhishGuard is a decision-support tool. It uses fixed rules to look for common signs of phishing and explains
        what it found. It <strong>cannot guarantee</strong> that every threat is detected, and it can sometimes flag
        genuine messages. Use it alongside good security practice and your own judgement.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate information and keep your password secure. You are responsible for activity on your account.</li>
        <li>You must be old enough to enter a binding agreement, or have a parent or guardian do so for you.</li>
      </ul>

      <h2>Acceptable use</h2>
      <ul>
        <li>Do not misuse PhishGuard, attempt to bypass scan limits, probe or disrupt the service, or use it to harm others.</li>
        <li>Do not submit content you have no right to share. Avoid pasting passwords or highly sensitive personal information.</li>
      </ul>

      <h2>Plans and payment</h2>
      <ul>
        <li><strong>Free:</strong> 5 scans per month at no cost.</li>
        <li><strong>Personal:</strong> R50 per month, billed monthly, with a higher monthly scan allowance. Payment details and cancellation steps are shown when you subscribe.</li>
        <li>Business and education pricing is agreed with us directly.</li>
        <li>Scan allowances reset at the start of each calendar month. Unused scans do not carry over.</li>
      </ul>

      <h2>Availability</h2>
      <p>We work to keep PhishGuard available, but we may pause it for maintenance or changes, and we do not promise uninterrupted service.</p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, PhishGuard is provided "as is" and we are not liable for losses that result
        from relying on a scan result or from the service being unavailable. Nothing in these terms limits any right
        you have under South African consumer law that cannot be limited.
      </p>

      <h2>Ending your account</h2>
      <p>You can delete your account at any time in Settings. We may suspend accounts that break these terms.</p>

      <h2>Governing law and contact</h2>
      <p>These terms are governed by the laws of the Republic of South Africa. Questions? <A href="/contact">Contact us</A>.</p>
    </LegalShell>
  );
}
