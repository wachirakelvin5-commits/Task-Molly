export type UserRole = 'client' | 'tasker' | 'admin';

export interface ServiceVerificationDoc {
  name: string;
  type: string;
  dataUrl?: string;
  size?: number;
  uploadedAt: string;
}

/** Keep in step with providerVerifications in firestore.rules. */
export type CredentialType = 'business_permit' | 'academic_cert' | 'professional_license' | 'trade_cert' | 'taskmolly_training';

export interface ServiceVerification {
  serviceId: string;
  serviceName: string;
  categoryGroup?: string;
  status: 'pending' | 'verified' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  selfie: ServiceVerificationDoc | null;
  idDocument: (ServiceVerificationDoc & {
    idType: 'national_id' | 'passport' | 'alien_card';
    idNumber: string;
  }) | null;
  credential: (ServiceVerificationDoc & {
    credentialType: CredentialType;
    documentNumber?: string;
    /** No longer asked for; older submissions may have it. */
    issuingAuthority?: string;
  }) | null;
  rejectionReason?: string;
  /** Set once an admin has locked the documents; the three files are then null. */
  lockedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  phone?: string;
  role: UserRole;
  displayName?: string;
  photoURL?: string;
  isVerified?: boolean;
  /** Set by an admin after checking their documents. Use this, not isVerified, which every account starts with. */
  docsVerifiedAt?: string;
  isOnline?: boolean;
  createdAt: string;
  walletBalance?: number;
  services?: string[];
  /** Ids of the services an admin approved (src/lib/serviceMatch.ts). Missing until first worked out. */
  activeServices?: string[];
  location?: string;
  serviceVerifications?: Record<string, ServiceVerification>;
}

export interface TaskerProfile {
  userId: string;
  serviceCategories: string[];
  experienceYears: number;
  serviceRadius: number;
  hourlyRate: number;
  isApproved: boolean;
  backgroundCheckStatus: string;
  rating: number;
  reviewCount: number;
}

export interface ServiceRequest {
  id: string;
  clientId: string;
  clientName?: string;
  serviceType: string;
  serviceCategory?: string;
  description: string;
  urgency: string;
  location?: string;
  status: 'pending' | 'accepted' | 'assigned' | 'in-progress' | 'awaiting-confirmation' | 'completed' | 'cancelled';
  providerId?: string;
  providerName?: string;
  rejectedProviderIds?: string[];
  issueReportedAt?: any;
  createdAt: any;
  postedAt?: any;
}

export interface Job {
  id: string;
  requestId: string;
  clientId: string;
  taskerId: string;
  agreedPrice: number;
  status: 'assigned' | 'in-progress' | 'completed' | 'cancelled';
  scheduledTime: string;
  completedAt?: string;
  rating?: number;
  review?: string;
}

export interface ChatMessage {
  id: string;
  jobId: string;
  senderId: string;
  text: string;
  timestamp: string;
}
