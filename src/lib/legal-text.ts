// The text of the Community guidelines, Terms and Privacy Policy shown in the app.
// DRAFT written 2026-12-15 from how the app works. Coach Cher (and ideally a lawyer) must review it before launch.
// Items to confirm are listed in the project doc "habitstackers-legal-review".
import { SUPPORT_EMAIL } from './support';

export type LegalDoc = 'guidelines' | 'terms' | 'privacy';
export type LegalSection = { heading: string; paragraphs: string[] };

export const UPDATED = 'December 20, 2026';

/** Shown before an account is deleted, in Privacy and on the membership notices. Matches the Terms. */
export const DELETE_ACCOUNT_WARNING =
  'This permanently deletes your profile, reflections, photos, progress and messages. Membership fees already paid are not refunded, except where Apple’s rules or the law require it.';
/** Apple keeps charging until the subscription is cancelled, even after the account is gone. */
export const APPLE_SUBSCRIPTION_NOTE = 'Deleting your account does not cancel your Apple subscription. Cancel it first so you are not charged again.';
/** Apple's own page for managing App Store subscriptions. */
export const APPLE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

export const TITLES: Record<LegalDoc, string> = {
  guidelines: 'Community guidelines.',
  terms: 'Terms.',
  privacy: 'Privacy policy.',
};

const guidelines: LegalSection[] = [
  {
    heading: 'A kind place to practise',
    paragraphs: [
      'The Feed is where members share small wins, hard days and encouragement. These guidelines keep it safe and welcoming for everyone.',
    ],
  },
  {
    heading: 'Please do',
    paragraphs: [
      'Be kind and respectful. Cheer others on. Share your own experience and keep other people’s stories private. Check in with Coach Cher or call a professional when you need support beyond the app.',
    ],
  },
  {
    heading: 'Please do not post',
    paragraphs: [
      'Harassment, bullying, hate or insults aimed at a person or a group. Sexual or violent content. Anything that shames, threatens or targets another member. Spam, ads or selling. Other people’s private information, such as a phone number, address or a photo of someone who did not agree. Anything illegal. Medical, legal or financial advice presented as fact.',
    ],
  },
  {
    heading: 'If something is not okay',
    paragraphs: [
      'Tap the three dots on a post and choose Report. Coach Cher is told right away and will look at it. You will not be named as the reporter. You can also block a member from the same menu so you no longer see their posts.',
      'In a private chat with another member, press and hold a message, or tap the three dots at the top of the chat, to report or block them. When you report, Coach Cher sees the messages you report so she can act on them. Once you block a member, neither of you can message the other.',
      'If you are in danger or thinking about harming yourself, please call your local emergency number or crisis line. Coach Cher cannot respond to emergencies through the app.',
    ],
  },
  {
    heading: 'What Coach Cher can do',
    paragraphs: [
      'Coach Cher and any coach she appoints can remove a post or a reported message that breaks these guidelines, our Terms or the law, and can remove a member from the community. We aim to act on a report within 24 hours. Posts that break the rules may be removed without notice.',
    ],
  },
  {
    heading: 'Questions',
    paragraphs: [`Write to ${SUPPORT_EMAIL}.`],
  },
];

const terms: LegalSection[] = [
  {
    heading: 'About HABITSETTERS',
    paragraphs: [
      'HABITSETTERS is a membership app run by Coach Cher. It offers a monthly practice of small daily habits (an Inner Set and an Outer Set), reflections, content from your coach and a community. By creating an account you agree to these Terms and the Privacy Policy and Community guidelines.',
    ],
  },
  {
    heading: 'Who can join',
    paragraphs: ['You must be 18 or older. You are responsible for keeping your password safe and for what happens in your account.'],
  },
  {
    heading: 'Not therapy or medical advice',
    paragraphs: [
      'HABITSETTERS is coaching and habit practice. It is not therapy, counselling, medical, legal or financial advice, and it does not replace a doctor or a mental health professional. In an emergency, call your local emergency number.',
    ],
  },
  {
    heading: 'Membership and payment',
    paragraphs: [
      'Membership gives you access to the monthly sets, reflections, content and community while it is active. Payments are handled by Apple. Prices, renewals and refunds follow Apple’s rules, and you manage or cancel your subscription in your Apple account settings. When a membership ends, you lose access to members-only parts of the app.',
    ],
  },
  {
    heading: 'Your content',
    paragraphs: [
      'You own what you post and write. By posting to the Feed or sharing a reflection, you let us show it to other members and to your coach inside the app. Private reflections are visible only to you. Your coach cannot read them. Do not post anything you do not have the right to share.',
    ],
  },
  {
    heading: 'Rules and removal',
    paragraphs: [
      'You agree to follow the Community guidelines. There is no tolerance for abusive or objectionable content. We can remove content and remove a member who breaks the rules, with or without notice. You can report a post or a message, or block a member, at any time.',
    ],
  },
  {
    heading: 'Ending your account',
    paragraphs: [
      'You can delete your account at any time in Profile, Settings, Privacy. This permanently deletes your profile, reflections, photos, progress and messages. Membership fees already paid are not refunded, except where Apple’s rules or the law require it. Deleting your account does not cancel your Apple subscription, so cancel it in your Apple account settings first.',
    ],
  },
  {
    heading: 'Changes and liability',
    paragraphs: [
      'We may update the app and these Terms, and we will tell you in the app about important changes. The app is provided as it is. To the extent the law allows, we are not liable for indirect losses from using it. Nothing here limits rights you have under the law where you live.',
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [`Questions or complaints: ${SUPPORT_EMAIL}.`],
  },
];

const privacy: LegalSection[] = [
  {
    heading: 'The short version',
    paragraphs: ['We collect only what we need to run your membership. We never sell your information. You can see, change and delete it in the app.'],
  },
  {
    heading: 'What we collect',
    paragraphs: [
      'Account: your name, email, date of birth and password (stored securely, never readable by us).',
      'Your practice: the tasks you check off, reminders you set, your why, your support style, your reflections and photos, your monthly check-in and reflection answers.',
      'Community: posts, replies, reactions, reports, messages with your coach and private messages with other members, and links you share (we fetch the page title and picture to show a preview).',
      'Device: a notification token so we can send reminders and alerts you choose. Payment details are handled by Apple, and we never see your card.',
    ],
  },
  {
    heading: 'How we use it',
    paragraphs: [
      'To run your account and membership, show your progress, send the notifications you turn on, let Coach Cher support you, keep the community safe, and fix problems. We do not use your information for advertising and we do not sell it.',
    ],
  },
  {
    heading: 'Who can see what',
    paragraphs: [
      'Your journal entries and reflection answers are private to you. No one else can read them, including Coach Cher and any coach she appoints. Only what you choose to share to the Feed is visible to other members and to your coach. Your name appears on your posts. Coach Cher and any coach she appoints can see your profile, progress, check-ins and your messages with them so they can support you and moderate the community. Private messages between you and another member are visible only to the two of you. If one of you reports messages in that chat, Coach Cher sees the messages that were reported, so she can act on them. Your birthday is shared only if you turn on the birthday greeting.',
    ],
  },
  {
    heading: 'Services we use',
    paragraphs: [
      'We use Supabase to store your data securely, Apple for payments and notifications, RevenueCat to confirm your App Store membership, and Expo’s notification service to deliver pushes. These providers handle data only to provide their service to us.',
    ],
  },
  {
    heading: 'Your choices',
    paragraphs: [
      'You can change what you share in Profile, Settings, Privacy, turn notifications on or off in Settings, and delete your account and all your data in the app at any time. To ask for a copy of your data or for help, write to us.',
    ],
  },
  {
    heading: 'Keeping data safe and how long we keep it',
    paragraphs: [
      'Your data is encrypted in transit and stored with access rules so members cannot read each other’s private information. We keep your data while your account exists. When you delete your account, your data is deleted. Backups may take a short time to clear. Reports of rule-breaking may be kept longer where needed to keep the community safe or meet legal duties.',
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [`Questions or requests about your privacy: ${SUPPORT_EMAIL}.`],
  },
];

export const LEGAL: Record<LegalDoc, LegalSection[]> = { guidelines, terms, privacy };
