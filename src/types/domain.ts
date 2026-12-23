export type LostReportStatus = 'SEARCHING' | 'RECOVERED' | 'CLOSED';
export type FoundPostStatus = 'OPEN' | 'RETURNED' | 'CLOSED';
export type MatchStatus = 'POSSIBLE' | 'DISMISSED' | 'COMPLETED';

export type DemoImageKey =
  | 'wallet'
  | 'student-card'
  | 'calculator'
  | 'airpods'
  | 'backpack';

export type User = {
  id: string;
  name: string;
  email: string;
  studentId: string;
  faculty: string;
  initials: string;
  verified?: boolean;
};

export type LostReport = {
  id: string;
  ownerId: string;
  itemName: string;
  category: string;
  color: string;
  privateDescription: string;
  possibleLocations: string[];
  lostAt: string;
  building?: string;
  campus?: string;
  lostUntil?: string;
  imageUri?: string;
  status: LostReportStatus;
  createdAt: string;
};

// Details of a found post that its finder may keep secret.
export type SecretField =
  | 'category' | 'color' | 'campus' | 'building' | 'room' | 'foundAt' | 'holdingStatus' | 'image';

// A secret detail is an empty string for everyone but the finder and the accepted claimant.
export type FoundPost = {
  id: string;
  finderId: string;
  finder?: { userId: string; fullName: string; maskedStudentId: string };
  campusCode?: string;
  buildingId?: string;
  categoryCode?: string;
  holdingStatus?: string;
  room?: string;
  imageUrl?: string;
  title: string;
  category: string;
  color: string;
  description: string;
  campus: string;
  building: string;
  specificLocation: string;
  foundAt: string;
  imageUri?: string;
  imageKey?: DemoImageKey;
  custody: string;
  secretFields?: SecretField[];
  questions?: SecretField[];
  hasSecretDescription?: boolean;
  secretDescription?: string;
  status: FoundPostStatus;
  createdAt: string;
};

export type Match = {
  id: string;
  lostReportId: string;
  foundPostId: string;
  score: number;
  reasons: string[];
  status: MatchStatus;
  isRead: boolean;
  createdAt: string;
};

export type Claim = {
  id: string;
  itemTitle?: string;
  foundPostId: string;
  lostPostId: string | null;
  claimantId: string;
  finderId: string;
  note: string;
  answers?: Partial<Record<SecretField, string>>;
  custody?: string;
  hasPhoto?: boolean;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED' | 'FAILED';
  handedOver: boolean;
  received: boolean;
  createdAt: string;
  contacts?: { finder: string; claimant: string };
};

export type Activities = {
  claims: Claim[];
  foundPosts: FoundPost[];
  matchedFoundPosts: FoundPost[];
  lostReports: LostReport[];
  matches: Match[];
};

export type NewLostReportInput = Omit<
  LostReport,
  'id' | 'ownerId' | 'status' | 'createdAt'
>;

export type NewFoundPostInput = Omit<
  FoundPost,
  'id' | 'finderId' | 'status' | 'createdAt' | 'imageKey'
>;

export type CreateResult = {
  id: string;
  matchCount: number;
};
