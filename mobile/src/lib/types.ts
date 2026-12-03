/** Formes renvoyées par l'API du site (voir src/server/types.ts et voisins côté web). */
export type PersonSummary = { id: string; name: string; username: string; photoUrl: string | null; isDemo: boolean; verified?: boolean };

export type MembershipKind = "REQUEST" | "INVITE";
export type MembershipStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "REMOVED" | "EXPIRED";
export type Visibility = "PUBLIC" | "REQUEST" | "INVITE_ONLY" | "PRIVATE";
export type Phase = "draft" | "cancelled" | "ended" | "ongoing" | "upcoming";

export type ViewerMembership = { id: string; kind: MembershipKind; status: MembershipStatus; initiatedByViewer: boolean } | null;

export type MomentCard = {
  id: string;
  title: string;
  description: string;
  category: string;
  vibeTags: string[];
  mediaType: "IMAGE" | "VIDEO" | "TEXT";
  mediaUrl: string | null;
  posterUrl: string | null;
  textTheme: string | null;
  city: string;
  area: string;
  placeName: string;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  capacity: number;
  acceptedCount: number;
  spotsLeft: number;
  status: string;
  visibility: Visibility;
  phase: Phase;
  isAdult: boolean;
  isDemo: boolean;
  isNew?: boolean;
  boosted?: boolean;
  hostRating?: { avg: number; count: number } | null;
  reasons?: string[];
  host: PersonSummary;
  attendeesPreview: PersonSummary[];
  viewerMembership: ViewerMembership;
  isHost: boolean;
};

export type MemberRow = {
  id: string;
  kind: MembershipKind;
  status: MembershipStatus;
  message: string | null;
  createdAt: string;
  user: PersonSummary;
  premium?: boolean;
};

export type MomentDetail = MomentCard & {
  address: string | null;
  addressHidden: boolean;
  addressMembersOnly: boolean;
  showAttendees: boolean;
  cancelReason: string | null;
  attendees: PersonSummary[];
  members: MemberRow[] | null;
  pendingCount: number;
};

export type FeedPage = { items: MomentCard[]; nextCursor: string | null };

export type Availability = {
  id: string;
  person: PersonSummary & { city: string };
  startsAt: string;
  endsAt: string;
  timezone: string;
  date: string;
  slot: string;
  startTime: string;
  endTime: string;
  city: string;
  area: string;
  categories: string[];
  note: string;
  hidden: boolean;
  isAdult: boolean;
  isMine: boolean;
};

export type InvitationRow = MemberRow & { moment: MomentCard };
export type Invitations = {
  invitationsReceived: InvitationRow[];
  requestsSent: InvitationRow[];
  requestsToReview: InvitationRow[];
  hostActivity: InvitationRow[];
  upcoming: InvitationRow[];
};

export type ToRate = { id: string; title: string; startsAt: string; left: number; people: PersonSummary[]; mediaUrl: string | null; textTheme: string | null; city: string };
export type RateTarget = PersonSummary & { isHost: boolean; alreadyRated: boolean };

export type Message = { id: string; body: string; createdAt: string; author: PersonSummary; mine: boolean };
export type Souvenir = { id: string; body: string; mediaType: "IMAGE" | "VIDEO" | "TEXT"; mediaUrl: string | null; posterUrl: string | null; createdAt: string; author: PersonSummary; canDelete: boolean };

export type Draft = {
  kind: "moment" | "availability";
  title: string;
  description: string;
  category: string;
  city: string;
  area: string;
  date: string | null;
  time: string | null;
  slot: string | null;
  capacity: number | null;
  vibeTags: string[];
  note: string;
  engine: "claude" | "rules";
};

export type Reputation = { avg: number; count: number; hostAvg: number | null; hostCount: number; badges: string[]; againPct?: number | null } | null;

export type PublicProfile = {
  id: string;
  name: string;
  username: string;
  bio: string;
  city: string;
  interests: string[];
  photoUrl: string | null;
  verified: boolean;
  tier: "free" | "plus" | "black";
  suspended: boolean;
  isSelf: boolean;
  memberSince: string;
  instagram: string | null;
  gallery: string[];
  reputation: Reputation;
  hosted: MomentCard[];
  attended: MomentCard[];
};

export type MyProfile = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  username: string;
  bio: string;
  city: string;
  interests: string[];
  photoUrl: string | null;
  showAdult: boolean;
  /** Date de naissance connue (18 ans ou plus) : pas besoin de confirmer son âge. */
  ageKnown?: boolean;
  showPastMoments: boolean;
  autoplayVideos: boolean;
  verified: boolean;
  /** Lancement sur invitation : false tant que le compte est en liste d'attente. Absent sur un ancien serveur : membre. */
  member?: boolean;
};
