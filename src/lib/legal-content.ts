/**
 * Legal documents shipped with the app.
 *
 * These are the published defaults for Uzywa (ritajet.com). An admin can
 * override any of them from /admin/legal; when the override is empty the text
 * below is what the public sees. They are written to satisfy a Merchant of
 * Record review (Paddle): a named seller, a clear description of the digital
 * product, prices in USD, delivery, refunds, cancellation, acceptable use,
 * AI limitations, privacy/GDPR basics, and a real support contact with a
 * stated response time.
 */

import { SUPPORT_EMAIL } from "./support-contact";

export { SUPPORT_EMAIL };
export const SELLER_NAME = "Abdlarhman Omar Ahmad Shaheen";
export const SELLER_CITY = "Amman, Jordan";
export const SITE_NAME = "Uzywa";
export const SITE_DOMAIN = "ritajet.com";
export const LEGAL_UPDATED = "9 August 2026";
/** The privacy policy changed on its own (conversations: only the last four are kept). */
export const PRIVACY_UPDATED = "9 December 2026";

export const TERMS_EN = `Last updated: ${LEGAL_UPDATED}

1. WHO WE ARE
${SITE_NAME} (${SITE_DOMAIN}) is an online study platform operated by ${SELLER_NAME}, an individual trader based in ${SELLER_CITY}. In these Terms "we", "us" and "${SITE_NAME}" mean that seller, and "you" means the person using the service.
Support email: ${SUPPORT_EMAIL}
We answer support messages within 2 business days.

2. WHAT THE SERVICE IS
${SITE_NAME} is a subscription web application for students. It gives you:
- Flashcards you create, import and review with spaced repetition.
- One-page summaries and study guides generated from your own notes and lecture files.
- Practice questions with written explanations.
- A to-do board, calendar and exam planner.
- German-language practice labs (articles, pronunciation, sentence building).
- Shared decks, classrooms and study spaces.
${SITE_NAME} is a study aid. It is not a university, it does not grant credits or certificates, and it is not medical, legal, financial or professional advice.

3. ACCOUNTS
You must be at least 16 years old, or 13 with the consent of a parent, guardian or school, to hold an account. You must give accurate details, keep your password secret and are responsible for everything done through your account. One account is for one person; sharing logins is not allowed. Tell us at ${SUPPORT_EMAIL} if you think your account has been used without permission.

4. PLANS AND WHAT EACH INCLUDES
We publish our current plans, allowances and prices at ${SITE_DOMAIN}/pricing. There is a free plan with limited allowances, and paid plans that raise those allowances and unlock extra study modes. The plan page at the moment of purchase is the definitive description of what you are buying.

5. PRICES, BILLING AND PAYMENT
5.1 All prices are shown and charged in US dollars (USD).
5.2 Paid plans are sold either for three (3) months or as a yearly pass covering twelve (12) months from the date of purchase.
5.3 Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service enquiries and handles returns.
5.4 Paddle collects the price plus any sales tax, VAT or GST required by your country and shows the total before you confirm the order.
5.5 Three-month subscriptions renew automatically every 3 months, and yearly passes renew at the end of the twelve-month term, at the then-current price, unless you cancel first.
5.6 We may change prices for future billing periods. If we do, we will tell you by email at least 14 days before the change takes effect, and you may cancel before it applies.

6. DELIVERY
Access is digital and immediate. As soon as payment is confirmed, your account is upgraded automatically and the paid features appear when you reload the site. Nothing is shipped. If your upgrade has not appeared within 30 minutes, email ${SUPPORT_EMAIL} and we will fix it.

7. CANCELLATION
You can cancel at any time from your account page or by emailing ${SUPPORT_EMAIL}. Cancelling stops the next renewal; you keep access until the end of the period you already paid for. We do not require a reason and we do not charge a cancellation fee.

8. REFUNDS
Our Refund Policy at ${SITE_DOMAIN}/refund-policy forms part of these Terms.

9. YOUR CONTENT
You keep ownership of everything you upload or write: notes, PDFs, photos, cards, summaries and answers. You give us a limited licence to store and process that content only in order to run the service for you (for example, to turn a lecture file into cards or a summary). We do not sell your content and we do not use it to advertise to you.
You promise that you have the right to upload what you upload, and that it does not infringe anyone's copyright. Do not upload material that you are not allowed to share, or content that is unlawful, hateful, or contains other people's personal data without their consent.

10. OUR CONTENT
The ${SITE_NAME} software, design, brand and any content we supply stay ours. Your subscription is a personal, non-transferable right to use the service. You may not resell, sublicense, scrape, mass-download or republish our content, or use it to build a competing product.

11. AI FEATURES AND THEIR LIMITS
Some features use automated language models to draft cards, summaries, questions and explanations from the material you provide. Generated output can be incomplete or wrong. Always check it against your own lectures and textbooks before relying on it, especially for exams or anything health related. We give no guarantee that generated content is accurate, complete or suitable for any particular exam or curriculum.

12. ACCEPTABLE USE
Do not: break the law; attack, overload or probe the service; use bots or scripts to bulk-generate content; resell your account; upload malware; attempt to bypass plan limits, payment or access controls; or harass other users in shared classrooms or spaces.

13. AVAILABILITY
We aim to keep the service available at all times, but we do not promise uninterrupted service. We may carry out maintenance, and we may change, add or remove features as the product develops. If we permanently remove a paid feature that was central to your plan, you may cancel and ask for a pro-rata refund of the unused period.

14. SUSPENSION AND TERMINATION
We may suspend or close an account that breaks these Terms, abuses the service, or is used fraudulently. Where the breach is not serious we will contact you first and give you a chance to put it right. If we close your account without cause, we refund the unused part of your current period.

15. LIABILITY
Nothing in these Terms limits liability that cannot be limited by law, including for fraud or for death or personal injury caused by negligence. Otherwise the service is provided "as is", and our total liability to you for any claim is limited to the amount you paid us in the 12 months before the claim.

16. CHANGES TO THESE TERMS
We may update these Terms. The "last updated" date at the top always shows the current version. If a change materially affects your rights, we will tell you by email or an in-app notice before it takes effect.

17. GOVERNING LAW
These Terms are governed by the laws of Jordan. If you are a consumer in the EU, the UK or another jurisdiction with mandatory consumer protection, nothing here removes rights you have under your local law.

18. CONTACT
${SELLER_NAME}
${SELLER_CITY}
Email: ${SUPPORT_EMAIL} (replies within 2 business days)
Billing, invoices and payment disputes are handled by Paddle.com, our Merchant of Record, and can also be raised at paddle.net.`;

export const REFUND_EN = `Last updated: ${LEGAL_UPDATED}

1. THE SHORT VERSION
If ${SITE_NAME} is not what you expected, email ${SUPPORT_EMAIL} within 30 days of your payment and we will refund it in full. No forms, no reason needed.

2. WHO PROCESSES REFUNDS
Our order process is conducted by our online reseller Paddle.com, the Merchant of Record for all our orders. Refunds are issued by Paddle to the original payment method. You can request a refund from us at ${SUPPORT_EMAIL} or directly through Paddle at paddle.net.

3. 30-DAY MONEY-BACK GUARANTEE
Every first purchase of a 3-month plan or yearly pass is covered by a 30-day money-back guarantee, counted from the moment payment is taken. This applies even though the product is digital and delivered immediately.

4. RENEWALS
If an automatic renewal charges you and you had not meant to continue, email us within 30 days of that charge and we will refund it and cancel the plan. To avoid renewals altogether, cancel from your account page before the renewal date.

5. AFTER 30 DAYS
After the 30-day window we do not usually refund the remainder of a period, but we will always cancel future renewals on request. We do make exceptions, and we refund in full, when:
- You were charged twice for the same period.
- Payment succeeded but your account was never upgraded.
- A paid feature you bought the plan for was unavailable for a prolonged period and we could not fix it.
- We close your account without cause; in that case the unused part of the period is refunded pro rata.

6. WHAT IS NOT REFUNDED
Accounts closed for serious breach of the Terms (fraud, reselling access, abuse of other users) are not refunded.

7. HOW LONG IT TAKES
We approve refund requests within 2 business days. Once approved, Paddle returns the money to your original payment method; banks usually show it within 5–10 business days.

8. CONTACT
${SELLER_NAME} — ${SELLER_CITY}
Email: ${SUPPORT_EMAIL} (replies within 2 business days)`;

export const PRIVACY_EN = `Last updated: ${PRIVACY_UPDATED}

1. WHO CONTROLS YOUR DATA
${SELLER_NAME}, ${SELLER_CITY}, operating ${SITE_NAME} (${SITE_DOMAIN}), is the data controller. Contact: ${SUPPORT_EMAIL} (replies within 2 business days).

2. WHAT WE COLLECT
- Account data: name, username, email address, optional phone number, password (stored only as a secure hash), profile picture if you add one.
- Study content: the subjects, flashcards, notes, uploaded PDFs and images, summaries, answers, to-dos and calendar entries you create.
- Usage data: which study modes you open, your review history and streaks, plan allowances used.
- Technical data: IP address, browser and device type, and the device records used for our "trusted devices" security feature.
- Payment data: we never see or store your card. Paddle, our Merchant of Record, processes payments and returns to us only your plan, order reference and billing country.

3. WHY WE USE IT AND OUR LEGAL BASIS
- To provide your account and study features — performance of our contract with you.
- To process purchases, renewals and refunds — performance of the contract and our legal obligations.
- To keep accounts secure, prevent fraud and enforce plan limits — our legitimate interests.
- To send service emails (verification, password reset, receipts, important changes) — contract and legitimate interests.
- To send optional product news or push notifications — only with your consent, withdrawable at any time.

4. AI PROCESSING
When you ask ${SITE_NAME} to build cards, summaries or questions from your material, the text or image you provide is sent to a language-model provider that performs the generation and returns the result. It is used to answer your request, not to advertise to you. Do not upload patient data, other people's personal data, or confidential material you are not allowed to share.

5. SHARING
We share data only with the processors needed to run the service: our cloud database and file hosting, our email sender, our push-notification service, our AI generation provider, and Paddle for payments and tax. We do not sell personal data, and we do not share it for advertising. We may disclose data if the law requires it.

6. INTERNATIONAL TRANSFERS
Our providers may process data outside your country, including in the EU and the United States. Where required, transfers rely on Standard Contractual Clauses or an equivalent safeguard.

 7. HOW LONG WE KEEP IT
Account and study content are kept while your account is open, with one exception: of your conversations with Uzywa only the last four are kept, and older ones (with their call records) are deleted automatically. After you ask us to delete your account, we keep it for 30 days before erasing it, so an accidental request can be reversed, and we erase it sooner if you ask. Billing records are kept for as long as tax law requires (normally 7 years). Security logs are kept for 12 months.

 8. YOUR RIGHTS
You can ask us to give you a copy of your data, correct it, export it or delete it, and you can object to or restrict processing or withdraw consent. Email ${SUPPORT_EMAIL} with your request and we will act within 30 days. If you are in the EEA or UK you may also complain to your local data-protection authority.

 8a. HOW TO ASK FOR DELETION
Send an email to ${SUPPORT_EMAIL} from the address you signed up with, with "Delete my account" in the subject and your username in the message. We confirm the request, then erase your account, profile, flashcards, lectures, questions, uploads and study history. Billing records created by a purchase have to stay for as long as tax law requires, and anything you chose to share publicly may need to be removed by you first or named in your email so we can remove it too.

9. COOKIES AND LOCAL STORAGE
We use only what the app needs: a session cookie/token to keep you signed in, local storage for your interface preferences and offline drafts, and basic anonymous counts of feature use. We do not run advertising or cross-site tracking cookies.

10. CHILDREN
${SITE_NAME} is for students aged 16 and over, or 13 and over with the consent of a parent, guardian or school. If we learn we hold data about a younger child without that consent, we delete it.

11. SECURITY
Data is encrypted in transit, passwords are hashed, database access is restricted per user by row-level security, and the site offers device-based sign-in protection. No system is perfectly secure; if a breach affects your data we will notify you and any regulator as the law requires.

12. CHANGES
We will update the date at the top when this policy changes and notify you in the app if the change is material.

13. CONTACT
${SELLER_NAME} — ${SELLER_CITY} — ${SUPPORT_EMAIL}`;
