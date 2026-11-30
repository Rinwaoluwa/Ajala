import { LINKS_ORIGIN } from '@core/config/links';

import type { BadgeCategory } from '../domain/rules/achievementRules';
import type { PersonReportReason } from '../domain/entities/PublicProfile';

/** The profile pages' words (Figma Profile, Other User, Saved activities, Achievements). */
export const profileViewCopy = {
  counters: {
    events: 'Meetups',
    countries: 'Countries',
    streak: 'Streak',
    streakValue: (days: number) => `${days}d`,
    streakSpoken: (days: number) => `${days}-day streak`,
  },
  notifications: 'Notifications',
  unreadNotifications: (n: number) => `Notifications, ${n} unread`,
  achievementsButton: 'Achievements',
  theirAchievements: (name: string) => ({
    title: `${name}’s achievements`,
    emptyBadgesTitle: 'No badges yet',
    emptyBadgesBody: `${name} hasn’t earned a badge yet. Badges unlock as they join meetups, events and plans.`,
    emptyStampsBody: `Every city ${name} joins an activity in adds a stamp to their passport.`,
  }),
  travelDetails: 'Travel details',
  /** What a tap does on languages, travel style and favourite places. */
  detailHint: 'Shows them all',
  travelJournal: 'Travel journal',
  openLink: (where: string) => `Opens ${where}`,
  settings: 'Settings',
  messages: 'Messages',
  message: 'Message',
  more: 'More options',
  editProfile: 'Edit profile',
  shareProfile: 'Share profile',
  aboutMe: 'A little more about me',
  languages: 'Languages',
  findMe: 'Find me elsewhere',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  website: 'Website',
  savedRow: 'Saved activities',
  // Not drawn on the profile pages: the setup steps' answers, shown back as pills.
  travelStyles: 'Travel style',
  favouriteDestinations: 'Favourite places',
  openToMeet: 'Open to meet',
  // The own profile's lists, at its foot: My posts and Saved as drawn, then Going and Requested.
  photos: {
    title: 'Featured Photos',
    count: (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`,
    seeAll: (n: number) => `See all ${n} photos`,
    empty: 'No photos yet.',
    add: 'Add photos',
    open: (name: string, n: number, of: number) => `${name}, photo ${n} of ${of}. Opens it full screen`,
  },
  achievements: {
    title: 'Achievements',
    seeAll: 'See all',
    summary: (earned: number, inProgress: number) =>
      `${earned} ${earned === 1 ? 'badge' : 'badges'} earned · ${inProgress} in progress`,
  },
  safety: {
    title: 'Safety tips',
    body: 'Meet in public, tell someone you trust where you’re going, and report anything that feels unsafe.',
  },
  activities: {
    title: 'Public activities',
    body: (name: string) => `Discover what ${name} is sharing with the community.`,
    hosting: 'Hosting',
    attending: 'Attending',
    // Not drawn: their shared upcoming plans (`GET /users/:id/plans`).
    plans: 'Upcoming',
    emptyHosting: (name: string) => `${name} isn't hosting anything right now.`,
    emptyAttending: (name: string) => `${name} hasn't been to anything yet.`,
    emptyPlans: (name: string) => `${name} has no upcoming plans.`,
    failed: 'These activities didn’t load.',
    retry: 'Try again',
    joining: (n: number) => `${n} joining`,
    // A post locked to the reader (MOB-077); the card opens the paywall.
    locked: { plan: 'Plans are a Pro feature', distance: 'Outside your area' },
    goPro: 'Go Pro to open',
    view: { meetup: 'View meetup', event: 'View event', plan: 'View plan', group: 'View group' },
  },
  types: { meetup: 'Meetup', event: 'Event', plan: 'Plan', group: 'Group' },
  hostingTag: 'Hosting',
  completedTag: 'Completed',
  goingTag: 'Going',
  options: {
    title: 'Profile options',
    share: 'Share profile',
    shareBody: 'Share this profile with others.',
    copy: 'Copy profile link',
    copyBody: 'Copy a link to this Ajala profile.',
    copied: 'Link copied',
    report: 'Report profile',
    reportBody: 'Let us know if something isn’t right.',
    block: 'Block user',
    blockBody: 'Review and confirm before blocking.',
    unblock: 'Unblock user',
    unblockBody: 'They’ll be able to see you and join your activities again.',
  },
  block: {
    title: (name: string) => `Block ${name}?`,
    body: 'You won’t see each other’s profiles or activities, and they won’t be told.',
    confirm: 'Block',
    cancel: 'Cancel',
    blocked: (name: string) => `You blocked ${name}.`,
  },
  report: {
    title: 'Report profile',
    intro: 'Help us keep Ajala safe. Choose a reason.',
    detailsLabel: 'Additional details',
    detailsRequired: 'Additional details (required)',
    placeholder: 'Tell us what happened…',
    cancel: 'Cancel',
    submit: 'Submit report',
    sent: 'Thanks — we’ll look into it.',
  },
  reportReasons: {
    harassment: 'Harassment or bullying',
    impersonation: 'Pretending to be someone else',
    spam: 'Spam or scam',
    inappropriate_content: 'Inappropriate content',
    other: 'Something else',
  } satisfies Record<PersonReportReason, string>,
  unavailable: {
    title: 'This profile isn’t available',
    body: 'The account may have been removed, or the person isn’t sharing it with you.',
    back: 'Go back',
  },
  failed: {
    title: 'Profile didn’t load',
    body: 'Check your connection and try again.',
    retry: 'Try again',
  },
  saved: {
    title: 'Saved activities',
    emptyTitle: 'Nothing saved yet',
    emptyBody: 'Tap the bookmark on any activity to keep it here.',
    explore: 'Explore activities',
    remove: 'Remove from saved',
    // Not drawn: a filter with nothing in it, and a list that failed to load.
    emptyFiltered: 'Nothing saved of this type yet.',
    failed: 'Your saved activities didn’t load.',
    retry: 'Try again',
    loading: 'Loading saved activities',
    // The card is the home feed's (`SavedPostCard`): its Join, in this screen's words.
    join: {
      join: 'Join',
      // A private post asks its host first: the button says Request, as Home's does (product, 25 Nov).
      request: 'Request',
      going: 'Going',
      requested: 'Requested',
      waitlisted: 'Waitlisted',
      hosting: 'Hosting',
      leaveTitle: 'Leave this one?',
      leaveBody: 'You can join again later if there is still room.',
      stay: 'Stay',
      leave: 'Leave',
    },
    // The card's foot: Comment and the bookmark.
    actions: {
      comment: 'Comment',
      comments: (n: number) => (n === 1 ? '1 comment' : `${n} comments`),
      save: 'Save',
      saved: 'Saved. Remove from saved',
      share: 'Share post',
    },
    // The words that go with a shared link; the link itself is added once (`shareLink`).
    shareText: (title: string) => `${title} on Ajala`,
    message: (name: string) => `Message ${name}`,
    postedBy: (name: string) => `Posted by ${name}. Opens their profile`,
  },
  badges: {
    title: 'Achievements',
    tabBadges: 'Badges',
    tabStamps: 'Stamps',
    earned: 'Earned',
    earnedCount: (n: number) => `${n} ${n === 1 ? 'badge' : 'badges'} earned`,
    inProgressCount: (n: number) => `${n} ${n === 1 ? 'achievement' : 'achievements'} in progress`,
    earnedPill: 'Badge earned 🎉',
    completed: (done: number, target: number) => `${done}/${target} completed`,
    toGo: (n: number) =>
      n === 0
        ? 'All experiences for this badge are done.'
        : `${n} more ${n === 1 ? 'experience' : 'experiences'} to unlock this badge`,
    exploreMore: 'Explore more',
    share: 'Share badge',
    shareMessage: (name: string) => `I earned the ${name} badge on Ajala.`,
    filters: {
      all: 'All',
      events: 'Events',
      groups: 'Groups',
      plans: 'Plans',
      general: 'All',
    } satisfies Record<BadgeCategory | 'all', string>,
    emptyTitle: 'Your first badge is one activity away',
    emptyBody: 'Join meetups, events and plans — badges unlock as you go.',
  },
  stamps: {
    journey: (city: string) => `Your ${city} journey`,
    theirJourney: (name: string, city: string) => `${name}’s ${city} journey`,
    eventsAttended: 'Events attended',
    experiences: 'Experiences',
    visited: 'Visited',
    attendedTitle: 'Events attended',
    progress: (city: string) => `${city} progress`,
    experienceCount: (n: number) => `${n} ${n === 1 ? 'experience' : 'experiences'}`,
    milestone: 'City Insider',
    milestoneDone: 'All experiences in this milestone completed',
    milestoneToGo: (n: number) => `${n} more to complete this milestone`,
    progressLabel: 'Progress',
    emptyTitle: 'No stamps yet',
    emptyBody: 'Every city you join an activity in adds a stamp to your passport.',
  },
} as const;

/** "https://<links host>/users/<id>" — share links live on the links host (backend answers D3). */
export const PROFILE_LINK_BASE = `${LINKS_ORIGIN}/users/`;
