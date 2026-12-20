// The text of the Community guidelines, Terms and Privacy Policy shown in the app.
// DRAFT written 2026-12-15 from how the app works, revised 2026-12-20 after Coach Cher's review.
// Not yet reviewed by a lawyer. Coach Cher (and ideally a lawyer) must approve it before launch.
import { SUPPORT_EMAIL } from './support';

export type LegalDoc = 'guidelines' | 'terms' | 'privacy';
export type LegalSection = { heading: string; paragraphs: string[] };

export const UPDATED = 'December 20, 2026';

/** The title of the delete-account confirmation, in Privacy and on the membership notices. */
export const DELETE_ACCOUNT_TITLE = 'Are you sure you want to delete your account?';
/** Shown before an account is deleted, in Privacy and on the membership notices. Matches the Terms. */
export const DELETE_ACCOUNT_WARNING =
  'Your profile, reflections, photos, progress and messages, including photos and files in your chats, will be permanently deleted. This cannot be undone. Membership fees already paid are not refunded, except where Apple’s rules or the law require it.';
/** Apple keeps charging until the subscription is cancelled, even after the account is gone. */
export const APPLE_SUBSCRIPTION_NOTE =
  'Deleting your account does not cancel your Apple subscription. Please cancel it in your Apple account settings first so that you are not charged again.';
/** Apple's own page for managing App Store subscriptions. */
export const APPLE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';
/** Shown to a member the coach removed from the community. Matches the Terms. */
export const REMOVED_NOTICE =
  'Your access to the HABITSETTERS community has ended because your account was removed for not following our Community guidelines or Terms. Removal does not cancel your Apple subscription. To stop future charges, please cancel it in your Apple account settings. Refund requests are handled by Apple under its own policies.';

export const TITLES: Record<LegalDoc, string> = {
  guidelines: 'Community guidelines.',
  terms: 'Terms.',
  privacy: 'Privacy policy.',
};

const guidelines: LegalSection[] = [
  {
    heading: 'Our community',
    paragraphs: [
      'The Feed and private chats are where members share progress, challenges and encouragement. These guidelines help keep HABITSETTERS safe and respectful for everyone.',
    ],
  },
  {
    heading: 'What we ask of every member',
    paragraphs: [
      'Be kind and respectful. Encourage one another. Share your own experience and keep other people’s stories private. Contact Coach Cher, or a qualified professional, when you need support beyond the app.',
    ],
  },
  {
    heading: 'A culture of kindness. Zero tolerance for disrespect.',
    paragraphs: [
      'The following is not allowed in posts, comments, messages, photos or files: harassment, bullying, hate or insults directed at a person or a group; sexual or violent content; anything that shames, threatens or targets another member; spam, advertising or selling; other people’s private information, such as a phone number, an address or a photo of someone who has not agreed to it; anything illegal; and medical, legal or financial advice presented as fact.',
    ],
  },
  {
    heading: 'Reporting a concern',
    paragraphs: [
      'To report a post, tap the three dots on the post and choose Report. To report a private message, press and hold the message, or tap the three dots at the top of the chat, and choose Report. Coach Cher will be notified right away and will review the report. Your name is not shared with her.',
      'When you report private messages, Coach Cher receives a copy of the reported messages, including any photos or files in them, so that she can take action. She cannot read the rest of your chat.',
      'You can also block a member from the same menus. Once you block a member, neither of you can message the other and you will no longer see their posts. They will not be notified.',
      'If you are in danger or thinking about harming yourself, please call your local emergency number or a crisis line. Coach Cher cannot respond to emergencies through the app.',
    ],
  },
  {
    heading: 'Moderation',
    paragraphs: [
      'Coach Cher and any coach she appoints may remove a post, comment or reported message that breaks these guidelines, our Terms or the law, and may remove a member from the community. We aim to review every report within 24 hours. Content that breaks these guidelines may be removed without notice.',
    ],
  },
  {
    heading: 'Questions',
    paragraphs: [`Please contact us at ${SUPPORT_EMAIL}.`],
  },
];

const terms: LegalSection[] = [
  {
    heading: 'About HABITSETTERS',
    paragraphs: [
      'HABITSETTERS is a membership app operated by Coach Cher. It offers a monthly practice of small daily habits (an Inner Set and an Outer Set), reflections, content from your coach and a member community. By creating an account, you agree to these Terms, our Privacy Policy and our Community guidelines.',
    ],
  },
  {
    heading: 'Eligibility',
    paragraphs: ['You must be 18 years of age or older to use HABITSETTERS. You are responsible for keeping your password secure and for all activity in your account.'],
  },
  {
    heading: 'Not therapy or medical advice',
    paragraphs: [
      'HABITSETTERS provides coaching and habit practice. It is not therapy, counselling, or medical, legal or financial advice, and it does not replace a doctor or a mental health professional. In an emergency, call your local emergency number.',
    ],
  },
  {
    heading: 'Membership, payment and renewal',
    paragraphs: [
      'A membership gives you access to the monthly sets, reflections, coach content and the community while it is active. Memberships are sold as auto-renewing subscriptions through Apple, billed monthly or yearly at the price shown in the app before you confirm. Payment is charged to your Apple account when you confirm the purchase.',
      'Your subscription renews automatically at the end of each period unless you cancel it at least 24 hours before the renewal date. You can manage or cancel your subscription at any time in your Apple account settings. Cancelling stops future renewals, and you keep access until the end of the period you have paid for. When a membership ends, you lose access to members-only parts of the app.',
    ],
  },
  {
    heading: 'Refunds',
    paragraphs: [
      'All payments are processed by Apple, and refund requests are handled by Apple under its own policies. Except where Apple’s rules or the law require otherwise, membership fees already paid are not refunded.',
    ],
  },
  {
    heading: 'Your content',
    paragraphs: [
      'You own the content you post and write. When you post to the Feed or share a reflection, you allow us to display it to other members and to your coach within the app. Your journal entries and reflection answers are private and visible only to you. Your coach cannot read them unless you choose to share them to the Feed.',
      'Messages, photos and files you send in a private chat are visible only to the people in that chat, except that a reported message is shared with Coach Cher as described in our Community guidelines. Please share only content you have the right to share.',
    ],
  },
  {
    heading: 'Acceptable use and removal',
    paragraphs: [
      'You agree to follow our Community guidelines. We have zero tolerance for abusive, hateful or objectionable content or behaviour. You can report a post or a message, or block a member, at any time. We may remove content, and may remove a member from the community, for breaking these Terms or the Community guidelines, with or without notice.',
    ],
  },
  {
    heading: 'If you are removed from the community',
    paragraphs: [
      'If you are removed, your access to members-only parts of the app ends immediately, and you cannot rejoin by purchasing a new membership. The private messages you sent to other members, including any photos and files in them, are deleted.',
      'Removal does not cancel your Apple subscription, because only you can cancel it. To stop future charges, please cancel your subscription in your Apple account settings. Refund requests for any remaining period are handled by Apple under its own policies. Your account is not deleted, and you can delete it at any time in the app.',
    ],
  },
  {
    heading: 'Deleting your account',
    paragraphs: [
      'You can delete your account at any time in Profile, Settings, Privacy. This permanently deletes your profile, reflections, photos, progress and messages, including the photos and files in your chats. Membership fees already paid are not refunded, except where Apple’s rules or the law require it. Deleting your account does not cancel your Apple subscription, so please cancel it in your Apple account settings first.',
    ],
  },
  {
    heading: 'Changes and liability',
    paragraphs: [
      'We may update the app and these Terms, and we will notify you in the app of any important changes. The app is provided as is. To the extent permitted by law, we are not liable for indirect losses arising from its use. Nothing in these Terms limits the rights you have under the law where you live.',
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [`For questions or complaints, please contact us at ${SUPPORT_EMAIL}.`],
  },
];

const privacy: LegalSection[] = [
  {
    heading: 'Summary',
    paragraphs: ['We collect only the information we need to run your membership. We never sell your information. You can view, change and delete it in the app.'],
  },
  {
    heading: 'What we collect',
    paragraphs: [
      'Account: your name, email address, date of birth and password (stored securely and never readable by us).',
      'Your practice: the tasks you complete, reminders you set, your why, your support style, your journal entries, reflections and photos, and your monthly check-in answers.',
      'Community and messages: posts, comments, reactions, reports, your messages with your coach and your private messages with other members, including any photos and files you send in a chat, and links you share (we retrieve the page title and image to show a preview).',
      'Device: a notification token so that we can send the reminders and alerts you choose. Payment details are handled by Apple, and we never see your card.',
    ],
  },
  {
    heading: 'How we use it',
    paragraphs: [
      'We use your information to run your account and membership, show your progress, send the notifications you turn on, allow Coach Cher to support you, keep the community safe and resolve problems. We do not use your information for advertising and we do not sell it.',
    ],
  },
  {
    heading: 'Who can see what',
    paragraphs: [
      'Your journal entries and reflection answers are private to you. No one else can read them, including Coach Cher and any coach she appoints. Only what you choose to share to the Feed is visible to other members and to your coach. Your name appears on your posts.',
      'Coach Cher and any coach she appoints can see your profile, progress and check-ins, and your messages with them, including any photos and files, so that they can support you and moderate the community.',
      'Private chats between you and another member, including any photos and files sent in them, are visible only to the two of you. Coach Cher cannot read them. If one of you reports messages from the chat, Coach Cher receives a copy of the reported messages, including any photos or files in them, so that she can review the report. She is not shown who made the report. She may delete the reported messages, which removes them for both members.',
      'If you block a member, neither of you can message the other. Your birthday is shared only if you turn on the birthday greeting.',
    ],
  },
  {
    heading: 'Photos and files in chats',
    paragraphs: [
      'You can send photos from your library or camera, and files such as PDFs and office documents, up to 10 MB each. Photos are resized and saved again on your phone before they are sent, which removes location and camera details. Photos and files are stored privately and can be opened only by the people allowed to see them, through secure links that expire.',
      'The app asks for access to your camera or photos only when you choose to add a photo. You can change this at any time in your phone’s Settings.',
    ],
  },
  {
    heading: 'Services we use',
    paragraphs: [
      'We use Supabase to store your data and files securely, Apple for payments and notifications, RevenueCat to confirm your App Store membership, and Expo’s notification service to deliver notifications. These providers process data only to provide their services to us.',
    ],
  },
  {
    heading: 'Your choices',
    paragraphs: [
      'You can change what you share in Profile, Settings, Privacy, turn notifications on or off in Settings, and delete your account and all of your data in the app at any time. To request a copy of your data or for help, please contact us.',
    ],
  },
  {
    heading: 'Data security and retention',
    paragraphs: [
      'Your data is encrypted in transit and stored with access rules that prevent members from reading each other’s private information. We keep your data while your account exists.',
      'When you delete a message, its photo or file is deleted too. When you delete your account, your data is deleted, including your chats and the photos and files in them. If a member is removed from the community, the private messages they sent to other members, and any photos and files in them, are deleted. Backups may take a short time to clear. Reports of rule-breaking may be kept longer where needed to keep the community safe or to meet legal obligations.',
    ],
  },
  {
    heading: 'Contact',
    paragraphs: [`For questions or requests about your privacy, please contact us at ${SUPPORT_EMAIL}.`],
  },
];

export const LEGAL: Record<LegalDoc, LegalSection[]> = { guidelines, terms, privacy };
