/** The info placards on the landing page, also reachable from the dashboards' corner menu. */
export interface InfoCard {
  title: string;
  content: string;
}

export const INFO_CARDS: InfoCard[] = [
  { 
    title: 'Get to Know Us', 
    content: 'Task Molly is Kenya\'s premier concierge and domestic service platform. Founded with the vision of simplifying modern living, we connect busy professionals and households with vetted, high-quality service providers. Our commitment is to excellence, reliability, and seamless service delivery.' 
  },
  { 
    title: 'How to reach us', 
    content: 'We are here to help! You can reach our support team via email at support.taskmolly254@gmail.com, or WhatsApp us at 0706220959. Our offices are open from 9:00 AM to 9:00 PM every day of the week, except on bank and national holidays.' 
  },
  { 
    title: 'Terms of Service', 
    // Shown by components/TermsView.tsx, the only copy of the terms.
    content: '' 
  },
  { 
    title: 'Privacy Policy', 
    content: `TASK-MOLLY PRIVACY POLICY

1. Introduction
Welcome to Task-Molly. Task-Molly (“Task-Molly,” “we,” “our,” “us”) operates a digital marketplace platform that connects individuals seeking services (“Clients”) with independent service providers (“Taskers”) for domestic and professional services. This Privacy Policy explains how we, as the data controller, collect, use, disclose, retain, and protect your personal information when you access or use our website, mobile applications, and related services (collectively, the “Services”).
By using Task-Molly, you acknowledge that you have read, understood, and agree to the practices described in this Policy. If you do not agree, please do not use our Services.

2. Information We Collect
We collect information to provide and improve our Services. This includes:
Information You Provide Directly:
Account Information: Full name, phone number, email address, profile details, and photographs.
Verification Details: Identification documents (e.g., national ID, passport) where required for background checks or regulatory compliance.
Transaction Information: Payment instructions and related details (processed via third parties like M-Pesa). We do not store full payment card or PIN details.
Communications: Records of your communications with Task-Molly or other users through the platform.
Service Details: Information related to service requests, bids, reviews, and ratings.

Information Collected Automatically:
Device and Log Data: IP address, device type, operating system, browser type, unique device identifiers, and mobile network information.
Usage Information: Pages viewed, features used, time spent, and other activity logs.
Location Data: With your consent, we collect precise or approximate location data to match Clients with nearby Taskers and improve service accuracy. If you use your current location on a request, we save that GPS point with it. Only you, our admins and the provider who accepts your request can see it, and the provider only until the job is signed off. We also send it to Photon, an address lookup service, to find your road.
Cookies and Tracking Technologies: We use cookies and similar technologies to authenticate users, remember preferences, analyze trends, and personalize your experience.

Information From Third Parties:
We may receive information from payment processors (e.g., M-Pesa payment confirmations), identity verification services, advertising and analytics partners, and social media platforms (if you link your account).

3. How We Use Your Information
We use the personal data we collect for the following purposes:
To provide, operate, maintain, and secure the Task-Molly platform.
To facilitate matches between Clients and Taskers and enable service transactions.
To process payments and transactions through trusted third-party providers.
To verify identities, conduct background checks (where applicable), and prevent fraud.
To communicate with you regarding services, updates, security alerts, and support messages.
To improve, personalize, and develop new features and services.
To comply with our legal and regulatory obligations under Kenyan law, including the Data Protection Act, 2019.

4. How We Share Your Information
We may share your information in the following limited circumstances:
With Other Users: Necessary information (e.g., name, profile, service history) is shared between Clients and Taskers to facilitate a booking.
With Service Providers (Data Processors): We engage trusted third-party vendors who act as data processors on our instructions to support our operations. This includes payment processors (M-Pesa), cloud hosting providers, analytics services, customer support tools, and marketing partners. These parties are contractually bound to protect your data.
For Legal Reasons: We may disclose information if required by law, a valid legal request, or to protect the rights, property, and safety of Task-Molly, our users, or the public. This includes cooperation with regulatory authorities and law enforcement agencies in Kenya.
Business Transfers: In connection with a merger, acquisition, or sale of assets, your information may be transferred as a business asset.
With Your Consent: We will share information with third parties when you direct us to do so.
We do not sell your personal data to third parties.

5. Your Data Protection Rights
In accordance with the Kenya Data Protection Act, 2019, you have the following rights regarding your personal data:
Right of Access: You may request a copy of the personal data we hold about you.
Right to Correction: You may request correction of inaccurate or incomplete data.
Right to Deletion: You may request the deletion of your account and associated personal data, subject to our need to retain it for legitimate business or legal reasons (see Section 6).
Right to Object to Processing: You may object to our processing of your personal data for certain purposes, such as direct marketing.
Right to Data Portability: Where applicable, you may request the transfer of your data to another service provider in a structured, machine-readable format.
Right to Withdraw Consent: Where processing is based on your consent, you may withdraw it at any time.
To exercise any of these rights, please contact us using the details in Section 12. We will respond to your request within the timeframe required by law.

6. Data Retention
We retain your personal data only for as long as is necessary to:
Fulfill the purposes for which it was collected.
Provide you with the Services.
Meet our legal, regulatory, tax, accounting, or reporting obligations under Kenyan law.
Resolve disputes and enforce our agreements (including our Terms of Service).
When retention is no longer necessary, we will securely delete or anonymize your data.

7. International Data Transfers
Your information may be transferred to, stored, and processed in countries other than Kenya, where our servers or third-party service providers are located. We ensure such transfers are subject to appropriate safeguards as required by the Data Protection Act, 2019, such as through the use of standard contractual clauses or your explicit consent.

8. Data Security
We implement appropriate administrative, technical, and organizational measures designed to protect your personal data against unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the Internet or electronic storage is 100% secure, and we cannot guarantee absolute security.

9. Children’s Privacy
Our Services are not directed to individuals under the age of 18. We do not knowingly collect personal information from minors. If we become aware that a minor has provided us with personal data, we will take steps to delete such information.

10. Links to Other Websites
Our platform may contain links to third-party websites. This Privacy Policy does not apply to those sites. We encourage you to review the privacy policies of any website you visit.

11. Dispute Resolution and Governing Law
This Privacy Policy and any disputes related to the processing of your personal data shall be governed by and construed in accordance with the laws of the Republic of Kenya. Any dispute shall be subject to the exclusive jurisdiction of the courts of Kenya.

12. Contact Us
If you have any questions, concerns, or requests regarding this Privacy Policy or our data practices, please contact our Data Protection Officer at:
Email: privacy.taskmolly254@gmail.com

13. Changes to This Policy
We may update this Privacy Policy from time to time. We will notify you of any material changes by posting the new policy on our platform and updating the "Last Updated" date. Your continued use of the Services after such changes constitutes your acceptance of the revised policy.` 
  },
  { 
    title: 'Open Forum', 
    content: 'Share anything on your mind. Every post gets its own ID, so your name is never shown. Like it, hate it, or leave a comment.' 
  },
  { 
    title: 'Fun Facts', 
    content: 'Did you know? Task Molly has completed over 10,000 tasks across Nairobi! Our most requested service is Deep Cleaning, and our fastest response time for an emergency plumbing request was just 18 minutes.' 
  },
];
