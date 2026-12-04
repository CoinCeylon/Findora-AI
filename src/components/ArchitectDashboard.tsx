import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  LayoutDashboard,
  Layers,
  Images,
  Inbox,
  CalendarClock,
  FileSpreadsheet,
  FolderKanban,
  FileText,
  SlidersHorizontal,
  Plus,
  Search,
  Edit,
  Trash2,
  RefreshCw,
  AlertCircle,
  MapPin,
  Send,
  Save,
  X,
  Loader2,
  ShieldCheck,
  Power,
  MessageSquare,
  Eye,
  EyeOff,
  Lock,
  ExternalLink,
  FileCheck2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import {
  ArchitectAvailabilitySlot,
  ArchitectConsultation,
  ArchitectConsultationMode,
  ArchitectConsultationStatus,
  ArchitectDocumentType,
  ArchitectEnquiryProject,
  ArchitectMilestoneStatus,
  ArchitectPortfolioItem,
  ArchitectPortfolioItemType,
  ArchitectProjectDocument,
  ArchitectProjectMilestone,
  ArchitectProjectStatus,
  ArchitectProposal,
  ArchitectProposalFeeItem,
  ArchitectTradeProfile,
  ServiceListing,
  ServicePriceType,
  ServiceProvider
} from '../types';
import { ArchitectService } from '../services/architectService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload } from './ServiceImageUpload';
import { GoogleMapPinPicker } from './RealGoogleMapPinPicker';
import { SectionLoadError } from './SectionLoadError';
import { SUPPORTED_CURRENCIES } from '../data/referenceData';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

type ArchitectTab =
  | 'overview'
  | 'services'
  | 'portfolio'
  | 'enquiries'
  | 'consultations'
  | 'proposals'
  | 'projects'
  | 'documents'
  | 'profile';

const ARCHITECT_SUBCATEGORIES = [
  { value: 'architectural_consultation', label: 'Architectural Consultation & Feasibility' },
  { value: 'residential_plans', label: 'Residential House Plans & 3D Elevations' },
  { value: 'interior_concept', label: 'Interior Architecture & Spatial Concepts' },
  { value: 'renovation_design', label: 'Renovation & Adaptive Reuse Design' },
  { value: 'permit_assistance', label: 'Council & Building Permit Drawing Assistance' },
  { value: 'commercial_design', label: 'Commercial, Hospitality & Mixed-Use Design' },
  { value: 'landscape_architecture', label: 'Site Planning & Landscape Integration' },
  { value: 'site_supervision', label: 'Construction Drawings & Site Observation' }
];

const ARCHITECT_DESIGN_SPECIALTIES = [
  'Residential Villas & Homes',
  'Tropical Modern Architecture',
  'Interior Spatial Planning',
  'Renovation & Extensions',
  'Multi-Storey Commercial Buildings',
  'Boutique Hotels & Hospitality',
  'Sustainable & Passive Cooling Design',
  'Municipal Permit & Council Sets',
  '3D Architectural Visualization',
  'Heritage & Timber Conservation'
];

const ARCHITECT_STAGE_OPTIONS = [
  'Pre-Design & Site Feasibility',
  'Concept Design & Massing',
  'Developed Design & 3D Visualization',
  'Municipal / Council Permit Drawings',
  'Technical Working Drawings & BOQ Inputs',
  'Tender Documentation',
  'Periodic Site Observation'
];

const PORTFOLIO_ITEM_TYPES: Array<{ value: ArchitectPortfolioItemType; label: string }> = [
  { value: 'photo', label: 'Completed Project Photo' },
  { value: 'drawing', label: 'Architectural Drawing' },
  { value: 'floor_plan', label: 'Floor Plan Layout' },
  { value: 'elevation', label: 'Section / Elevation' },
  { value: 'concept_render', label: '3D Concept Render' },
  { value: 'interior_sample', label: 'Interior Material / Spatial Sample' }
];

const PORTFOLIO_CATEGORIES = [
  { value: 'residential', label: 'Residential' },
  { value: 'interior', label: 'Interior Design' },
  { value: 'renovation', label: 'Renovation / Extension' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'hospitality', label: 'Hospitality & Resort' },
  { value: 'urban_planning', label: 'Site & Master Planning' }
];

const CONSULTATION_MODES: Array<{ value: ArchitectConsultationMode; label: string }> = [
  { value: 'video', label: 'Video Call' },
  { value: 'in_person', label: 'Studio Meeting' },
  { value: 'site_visit', label: 'On-Site Visit' },
  { value: 'phone', label: 'Phone Consultation' }
];

const CONSULTATION_STATUSES: Array<{ value: ArchitectConsultationStatus; label: string }> = [
  { value: 'requested', label: 'Requested' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rescheduled', label: 'Rescheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' }
];

const PROJECT_STATUSES: Array<{ value: ArchitectProjectStatus; label: string }> = [
  { value: 'requested', label: 'New Enquiry' },
  { value: 'proposed', label: 'Proposal Sent' },
  { value: 'accepted', label: 'Scope Accepted' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'awaiting_client_feedback', label: 'Awaiting Client Review' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' }
];

const MILESTONE_STATUSES: Array<{ value: ArchitectMilestoneStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'awaiting_client_feedback', label: 'Awaiting Client Feedback' },
  { value: 'completed', label: 'Completed' }
];

const DOCUMENT_TYPES: Array<{ value: ArchitectDocumentType; label: string }> = [
  { value: 'drawing', label: 'Architectural Drawing' },
  { value: 'floor_plan', label: 'Floor Plan' },
  { value: 'permit_pack', label: 'Permit Submission Set' },
  { value: 'specification', label: 'Material & Technical Specification' },
  { value: 'proposal_pdf', label: 'Proposal / Fee Schedule PDF' },
  { value: 'contract', label: 'Client Scope Agreement' },
  { value: 'site_photo', label: 'Site Survey / Progress Photo' },
  { value: 'other', label: 'Other Project File' }
];

const DEFAULT_WEEKLY_SLOTS: ArchitectAvailabilitySlot[] = [
  { day: 'Monday', enabled: true, startTime: '09:00', endTime: '17:30' },
  { day: 'Tuesday', enabled: true, startTime: '09:00', endTime: '17:30' },
  { day: 'Wednesday', enabled: true, startTime: '09:00', endTime: '17:30' },
  { day: 'Thursday', enabled: true, startTime: '09:00', endTime: '17:30' },
  { day: 'Friday', enabled: true, startTime: '09:00', endTime: '17:30' },
  { day: 'Saturday', enabled: true, startTime: '09:30', endTime: '14:00' },
  { day: 'Sunday', enabled: false, startTime: '10:00', endTime: '13:00' }
];

const STATUS_LABEL_MAP: Record<string, string> = {
  requested: 'New Enquiry',
  proposed: 'Proposal Sent',
  accepted: 'Accepted Agreement',
  in_progress: 'In Progress',
  awaiting_client_feedback: 'Awaiting Client Review',
  completed: 'Completed',
  cancelled: 'Cancelled'
};

const formatMoney = (amount: number, currency = 'LKR') => {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${currency} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const makeFeeRow = (phase = 'Design Stage', description = '', amount = 0): ArchitectProposalFeeItem => ({
  id: `fee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  phase,
  description,
  amount
});

export const ArchitectDashboard: React.FC = () => {
  const { setActiveView, signOut } = useApp();
  const { toast, confirmAction } = useFeedback();

  const [activeTab, setActiveTab] = useState<ArchitectTab>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});

  const [provider, setProvider] = useState<ServiceProvider | null>(null);
  const [tradeDetails, setTradeDetails] = useState<ArchitectTradeProfile | null>(null);
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [portfolio, setPortfolio] = useState<ArchitectPortfolioItem[]>([]);
  const [enquiries, setEnquiries] = useState<ArchitectEnquiryProject[]>([]);
  const [consultations, setConsultations] = useState<ArchitectConsultation[]>([]);
  const [proposals, setProposals] = useState<ArchitectProposal[]>([]);
  const [milestones, setMilestones] = useState<ArchitectProjectMilestone[]>([]);
  const [documents, setDocuments] = useState<ArchitectProjectDocument[]>([]);
  const [metrics, setMetrics] = useState({
    openEnquiries: 0,
    upcomingConsultations: 0,
    proposalsAwaitingResponse: 0,
    activeProjects: 0,
    completedProjects: 0,
    activeServices: 0,
    publicPortfolioCount: 0,
    privatePortfolioCount: 0,
    sharedDocumentsCount: 0
  });

  // Services CRUD state
  const [serviceSearch, setServiceSearch] = useState('');
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceListing | null>(null);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    subcategory: 'architectural_consultation',
    description: '',
    pricingType: 'quote' as ServicePriceType,
    basePrice: '0',
    currency: 'LKR',
    unit: 'per project',
    architecturalStage: 'Concept Design & Massing',
    deliverablesSummary: '',
    revisionRounds: '2',
    estimatedDurationText: '',
    durationMinutes: '',
    serviceArea: '',
    pricingNotes: '',
    isAvailable: true,
    instantBooking: false,
    imageUrl: '',
    imagekitFileId: '',
    imagekitFilePath: ''
  });
  const [sessionServiceUploadedIds, setSessionServiceUploadedIds] = useState<string[]>([]);
  const [isSavingService, setIsSavingService] = useState(false);

  // Portfolio CRUD state
  const [portfolioVisibilityFilter, setPortfolioVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [portfolioTypeFilter, setPortfolioTypeFilter] = useState<string>('all');
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [editingPortfolioItem, setEditingPortfolioItem] = useState<ArchitectPortfolioItem | null>(null);
  const [portfolioForm, setPortfolioForm] = useState({
    title: '',
    description: '',
    projectCategory: 'residential',
    itemType: 'photo' as ArchitectPortfolioItemType,
    serviceListingId: '',
    locationLabel: '',
    areaSqm: '',
    completionYear: '',
    designNotes: '',
    isPublished: false,
    imageUrl: '',
    imagekitFileId: '',
    imagekitFilePath: ''
  });
  const [sessionPortfolioUploadedIds, setSessionPortfolioUploadedIds] = useState<string[]>([]);
  const [isSavingPortfolio, setIsSavingPortfolio] = useState(false);

  // Enquiries state
  const [enquiryFilter, setEnquiryFilter] = useState<string>('all');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  // Consultations CRUD state
  const [consultationFilter, setConsultationFilter] = useState<string>('all');
  const [isConsultationModalOpen, setIsConsultationModalOpen] = useState(false);
  const [editingConsultation, setEditingConsultation] = useState<ArchitectConsultation | null>(null);
  const [consultationForm, setConsultationForm] = useState({
    bookingId: '',
    serviceListingId: '',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    consultationMode: 'video' as ArchitectConsultationMode,
    scheduledDate: '',
    scheduledTime: '10:00',
    durationMinutes: '60',
    locationOrLink: '',
    agenda: '',
    providerNotes: '',
    status: 'confirmed' as ArchitectConsultationStatus
  });
  const [isSavingConsultation, setIsSavingConsultation] = useState(false);

  // Proposal Builder state
  const [proposalForm, setProposalForm] = useState({
    proposalId: '',
    title: '',
    scopeOfWork: '',
    deliverablesText:
      'Architectural Concept Drawings\n3D Massing Views\nPreliminary Floor Plans',
    feeBreakdown: [
      makeFeeRow('Stage 1 · Concept & Schematic Design', 'Site appraisal, concept plans, and 3D study', 0),
      makeFeeRow('Stage 2 · Developed Design & Documentation', 'Dimensioned floor plans, elevations, and sections', 0)
    ] as ArchitectProposalFeeItem[],
    overrideEstimate: '',
    currency: 'LKR',
    estimatedTimeline: '4 - 6 weeks',
    validUntil: '',
    termsAndConditions:
      'This proposal is a non-binding fee estimate until accepted by the client. Municipal and third-party statutory approval fees are separate unless itemized above.'
  });
  const [isSavingProposal, setIsSavingProposal] = useState(false);

  // Projects & Milestones state
  const [projectFilter, setProjectFilter] = useState<'active' | 'awaiting' | 'completed' | 'all'>('active');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [milestoneForm, setMilestoneForm] = useState({
    editingId: '',
    title: '',
    stageName: 'Concept Design & Massing',
    dueDate: '',
    description: '',
    status: 'pending' as ArchitectMilestoneStatus,
    sortOrder: '1'
  });
  const [isSavingMilestone, setIsSavingMilestone] = useState(false);

  // Documents CRUD state
  const [docProjectFilter, setDocProjectFilter] = useState<string>('all');
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    bookingId: '',
    title: '',
    documentType: 'drawing' as ArchitectDocumentType,
    versionLabel: 'v1.0',
    notes: '',
    isSharedWithClient: true,
    fileName: '',
    fileUrl: '',
    imagekitFileId: '',
    imagekitFilePath: '',
    mimeType: '',
    fileSize: 0
  });
  const [sessionDocUploadedIds, setSessionDocUploadedIds] = useState<string[]>([]);
  const [isSavingDoc, setIsSavingDoc] = useState(false);

  // Studio Profile & Availability form state
  const [profileForm, setProfileForm] = useState({
    businessName: '',
    contactPerson: '',
    phone: '',
    whatsappNumber: '',
    email: '',
    city: '',
    address: '',
    latitude: null as number | null,
    longitude: null as number | null,
    formattedAddress: '',
    placeId: '',
    serviceRadiusKm: '25',
    workingHours: '09:00 - 17:30 (Mon - Fri)',
    serviceAreas: '',
    professionalRegistrationNo: '',
    studioCredentialsNote: '',
    designSpecialties: [] as string[],
    architecturalStages: ['Concept Design', 'Developed Design', 'Technical & Permit Drawings'] as string[],
    permitAssistanceScope: '',
    consultationFee: '',
    consultationDurationMinutes: '60',
    consultationModes: ['video', 'in_person', 'site_visit'] as ArchitectConsultationMode[],
    weeklySlots: DEFAULT_WEEKLY_SLOTS,
    advanceNoticeDays: '1',
    bookingNotes: '',
    acceptingNewConsultations: true,
    contactPreference: 'phone_and_app' as ArchitectTradeProfile['contactPreference'],
    teamSize: '1',
    portfolioNotes: '',
    description: '',
    nativeCurrency: 'LKR',
    siteVisitAvailable: true,
    isOnline: true
  });
  const [customSpecialtyInput, setCustomSpecialtyInput] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const loadPortal = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setLoadError(null);
    setSectionErrors({});
    const res = await ArchitectService.fetchPortal();
    if (!res.success || !res.provider) {
      setLoadError(sanitizeUserErrorMessage(res.error, FRIENDLY_LISTINGS_ERROR));
      setIsLoading(false);
      return;
    }

    const p = res.provider || null;
    const td = res.tradeDetails || null;
    const nextEnquiries = Array.isArray(res.enquiries) ? res.enquiries : [];

    setProvider(p);
    setTradeDetails(td);
    setServices(Array.isArray(res.services) ? res.services : []);
    setPortfolio(Array.isArray(res.portfolio) ? res.portfolio : []);
    setEnquiries(nextEnquiries);
    setConsultations(Array.isArray(res.consultations) ? res.consultations : []);
    setProposals(Array.isArray(res.proposals) ? res.proposals : []);
    setMilestones(Array.isArray(res.milestones) ? res.milestones : []);
    setDocuments(Array.isArray(res.documents) ? res.documents : []);
    setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});
    if (res.metrics) setMetrics(res.metrics);

    if (p || td) {
      setProfileForm({
        businessName: p?.businessName || p?.name || '',
        contactPerson: (p as any)?.contactPerson || '',
        phone: p?.contactPhone || p?.phone || '',
        whatsappNumber: (p as any)?.whatsappNumber || '',
        email: p?.contactEmail || '',
        city: p?.city || '',
        address: p?.physicalAddress || p?.formattedAddress || p?.address || '',
        latitude: p?.latitude ?? null,
        longitude: p?.longitude ?? null,
        formattedAddress: p?.formattedAddress || '',
        placeId: p?.placeId || '',
        serviceRadiusKm: String(p?.serviceRadiusKm ?? 25),
        workingHours: td?.workingHours || p?.operatingHours || '09:00 - 17:30 (Mon - Fri)',
        serviceAreas: td?.serviceAreas || p?.city || '',
        professionalRegistrationNo: td?.professionalRegistrationNo || '',
        studioCredentialsNote: td?.studioCredentialsNote || '',
        designSpecialties: Array.isArray(td?.designSpecialties) ? td.designSpecialties : [],
        architecturalStages:
          Array.isArray(td?.architecturalStages) && td.architecturalStages.length > 0
            ? td.architecturalStages
            : ['Concept Design', 'Developed Design', 'Technical & Permit Drawings'],
        permitAssistanceScope: td?.permitAssistanceScope || '',
        consultationFee: td?.consultationFee != null ? String(td.consultationFee) : '',
        consultationDurationMinutes: String(td?.consultationDurationMinutes ?? 60),
        consultationModes:
          Array.isArray(td?.consultationModes) && td.consultationModes.length > 0
            ? td.consultationModes
            : ['video', 'in_person', 'site_visit'],
        weeklySlots:
          Array.isArray(td?.consultationAvailability?.weeklySlots) &&
          td.consultationAvailability.weeklySlots.length > 0
            ? td.consultationAvailability.weeklySlots
            : DEFAULT_WEEKLY_SLOTS,
        advanceNoticeDays: String(td?.consultationAvailability?.advanceNoticeDays ?? 1),
        bookingNotes: td?.consultationAvailability?.bookingNotes || '',
        acceptingNewConsultations: td?.consultationAvailability?.acceptingNewConsultations !== false,
        contactPreference: td?.contactPreference || 'phone_and_app',
        teamSize: String(td?.teamSize ?? 1),
        portfolioNotes: td?.portfolioNotes || '',
        description: p?.description || '',
        nativeCurrency: td?.nativeCurrency || p?.nativeCurrency || 'LKR',
        siteVisitAvailable: td?.siteVisitAvailable !== false,
        isOnline: p?.isOnline !== false
      });
    }

    setSelectedEnquiryId((prev) => {
      if (prev && nextEnquiries.some((e) => e.id === prev)) return prev;
      return nextEnquiries[0]?.id || null;
    });
    setSelectedProjectId((prev) => {
      if (prev && nextEnquiries.some((e) => e.id === prev)) return prev;
      return nextEnquiries[0]?.id || null;
    });
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadPortal(false);
  }, [loadPortal]);

  const currency = profileForm.nativeCurrency || provider?.nativeCurrency || 'LKR';

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.id === selectedEnquiryId) || null,
    [enquiries, selectedEnquiryId]
  );

  const selectedProject = useMemo(
    () => enquiries.find((e) => e.id === selectedProjectId) || null,
    [enquiries, selectedProjectId]
  );

  // Sync proposal form when selected enquiry changes
  useEffect(() => {
    if (!selectedEnquiry) return;
    const latest = selectedEnquiry.proposal;
    if (latest) {
      const breakdown = Array.isArray(latest.feeBreakdown) ? latest.feeBreakdown : [];
      const sumBreakdown = breakdown.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      const hasOverride = Math.abs((Number(latest.feeEstimate) || 0) - sumBreakdown) > 0.01;
      setProposalForm({
        proposalId: latest.id,
        title: latest.title || `Architectural Proposal for ${selectedEnquiry.customerName}`,
        scopeOfWork: latest.scopeOfWork || '',
        deliverablesText:
          Array.isArray(latest.deliverables) && latest.deliverables.length > 0
            ? latest.deliverables.join('\n')
            : 'Architectural Concept Drawings\nPreliminary Floor Plans',
        feeBreakdown:
          breakdown.length > 0
            ? breakdown.map((item) => ({ ...item }))
            : [makeFeeRow('Design Stage', 'Architectural design & concept deliverables', latest.feeEstimate || 0)],
        overrideEstimate: hasOverride ? String(latest.feeEstimate) : '',
        currency: latest.currency || currency,
        estimatedTimeline: latest.estimatedTimeline || '4 - 6 weeks',
        validUntil: latest.validUntil ? latest.validUntil.slice(0, 10) : '',
        termsAndConditions:
          latest.termsAndConditions ||
          'This proposal is a non-binding fee estimate until accepted by the client. Municipal and statutory permit authority fees are separate unless explicitly included.'
      });
    } else {
      setProposalForm({
        proposalId: '',
        title: selectedEnquiry.serviceTitle
          ? `${selectedEnquiry.serviceTitle} Proposal — ${selectedEnquiry.customerName}`
          : `Architectural Design Proposal — ${selectedEnquiry.customerName}`,
        scopeOfWork:
          selectedEnquiry.notes ||
          `Architectural feasibility review, spatial concept development, and technical design scope for ${selectedEnquiry.customerName}.`,
        deliverablesText:
          'Site Appraisal & Spatial Brief Summary\nConcept Floor Plans & Section Studies\nPreliminary 3D Massing Views\nDesign Review Consultation',
        feeBreakdown: [
          makeFeeRow('Stage 1 · Feasibility & Concept Design', 'Site brief, zoning study & concept plans', 0),
          makeFeeRow('Stage 2 · Developed Design', 'Refined layouts, elevations & material direction', 0)
        ],
        overrideEstimate: '',
        currency,
        estimatedTimeline: '4 - 6 weeks',
        validUntil: '',
        termsAndConditions:
          'This proposal is a non-binding fee estimate until accepted by the client. Statutory municipal submission approval depends on local authority review and cannot be guaranteed.'
      });
    }
  }, [selectedEnquiry?.id, selectedEnquiry?.proposal?.id, selectedEnquiry?.proposal?.updatedAt, currency]);

  const proposalCalculatedTotal = useMemo(() => {
    const sum = proposalForm.feeBreakdown.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
    if (proposalForm.overrideEstimate.trim() !== '') {
      const ov = Number(proposalForm.overrideEstimate);
      if (Number.isFinite(ov) && ov >= 0) return ov;
    }
    return sum;
  }, [proposalForm.feeBreakdown, proposalForm.overrideEstimate]);

  // Quick toggle accepting new enquiries in header
  const handleToggleOnline = async () => {
    const nextOnline = !(provider?.isOnline !== false);
    const res = await ArchitectService.updateProfile({
      providerId: provider?.id,
      isOnline: nextOnline
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update studio status.', { title: 'Update Failed' });
      return;
    }
    if (res.provider) setProvider(res.provider);
    setProfileForm((prev) => ({ ...prev, isOnline: nextOnline }));
    toast.success(
      nextOnline
        ? 'Your studio listings are live and open for new client enquiries.'
        : 'Your studio has been paused from receiving new bookings.',
      { title: nextOnline ? 'Accepting Enquiries' : 'Studio Paused' }
    );
  };

  // ==============================================================
  // Service Listing Handlers
  // ==============================================================
  const openCreateService = () => {
    setEditingService(null);
    setSessionServiceUploadedIds([]);
    setServiceForm({
      title: '',
      subcategory: 'architectural_consultation',
      description: '',
      pricingType: 'quote',
      basePrice: '0',
      currency,
      unit: 'per project',
      architecturalStage: 'Concept Design & Massing',
      deliverablesSummary: '',
      revisionRounds: '2',
      estimatedDurationText: '',
      durationMinutes: '',
      serviceArea: profileForm.serviceAreas || provider?.city || '',
      pricingNotes: '',
      isAvailable: true,
      instantBooking: false,
      imageUrl: '',
      imagekitFileId: '',
      imagekitFilePath: ''
    });
    setIsServiceModalOpen(true);
  };

  const openEditService = (svc: ServiceListing) => {
    setEditingService(svc);
    setSessionServiceUploadedIds([]);
    const attrs = (svc.attributes || {}) as Record<string, any>;
    setServiceForm({
      title: svc.title || '',
      subcategory: String(svc.subcategory || 'architectural_consultation'),
      description: svc.description || '',
      pricingType: (svc.priceType || svc.pricing_type || 'quote') as ServicePriceType,
      basePrice: String(svc.basePrice ?? svc.price ?? 0),
      currency: svc.currency || currency,
      unit: svc.unit || 'per project',
      architecturalStage: String(attrs.architecturalStage || 'Concept Design & Massing'),
      deliverablesSummary: String(attrs.deliverablesSummary || ''),
      revisionRounds: attrs.revisionRounds != null ? String(attrs.revisionRounds) : '2',
      estimatedDurationText: svc.estimatedDurationText || '',
      durationMinutes: svc.durationMinutes != null ? String(svc.durationMinutes) : '',
      serviceArea: svc.serviceAreaText || svc.service_area || '',
      pricingNotes: svc.pricingNotes || '',
      isAvailable: svc.isAvailable !== false && svc.is_available !== false,
      instantBooking: Boolean(svc.instantBooking ?? svc.instant_booking),
      imageUrl: svc.imageUrl || svc.image_url || '',
      imagekitFileId: svc.imagekitFileId || svc.imagekit_file_id || '',
      imagekitFilePath: svc.imagekitFilePath || svc.imagekit_file_path || ''
    });
    setIsServiceModalOpen(true);
  };

  const closeServiceModalWithCleanup = async () => {
    if (sessionServiceUploadedIds.length > 0) {
      await ImageKitService.cleanupFiles(sessionServiceUploadedIds, { providerId: provider?.id });
    }
    setSessionServiceUploadedIds([]);
    setIsServiceModalOpen(false);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.title.trim()) {
      toast.error('Please enter an architectural service title.', { title: 'Title Required' });
      return;
    }
    const priceNum = Number(serviceForm.basePrice || 0);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      toast.error('Base fee must be 0 or greater.', { title: 'Invalid Fee' });
      return;
    }

    setIsSavingService(true);
    const payload = {
      providerId: provider?.id,
      title: serviceForm.title.trim(),
      subcategory: serviceForm.subcategory,
      description: serviceForm.description.trim(),
      pricingType: serviceForm.pricingType,
      basePrice: priceNum,
      currency: serviceForm.currency || currency,
      unit: serviceForm.unit.trim() || null,
      architecturalStage: serviceForm.architecturalStage.trim() || null,
      deliverablesSummary: serviceForm.deliverablesSummary.trim() || null,
      revisionRounds: serviceForm.revisionRounds !== '' ? Number(serviceForm.revisionRounds) : null,
      estimatedDurationText: serviceForm.estimatedDurationText.trim() || null,
      durationMinutes: serviceForm.durationMinutes ? Number(serviceForm.durationMinutes) : null,
      serviceArea: serviceForm.serviceArea.trim() || null,
      pricingNotes: serviceForm.pricingNotes.trim() || null,
      isAvailable: serviceForm.isAvailable,
      instantBooking: serviceForm.instantBooking,
      imageUrl: serviceForm.imageUrl || null,
      imagekitFileId: serviceForm.imagekitFileId || null,
      imagekitFilePath: serviceForm.imagekitFilePath || null
    };

    const res = editingService
      ? await ArchitectService.updateService(editingService.id, payload)
      : await ArchitectService.createService(payload);

    setIsSavingService(false);
    if (!res.success) {
      toast.error(res.error || 'Could not save architectural service.', { title: 'Save Failed' });
      return;
    }

    const usedId = serviceForm.imagekitFileId;
    const orphanSessionIds = sessionServiceUploadedIds.filter((id) => id !== usedId);
    if (orphanSessionIds.length > 0) {
      await ImageKitService.cleanupFiles(orphanSessionIds, { providerId: provider?.id });
    }
    setSessionServiceUploadedIds([]);
    setIsServiceModalOpen(false);
    toast.success(
      editingService ? 'Architectural offering updated.' : 'Architectural offering published.',
      { title: 'Service Saved' }
    );
    await loadPortal(true);
  };

  const handleToggleServiceAvailable = async (svc: ServiceListing) => {
    const nextAvail = !(svc.isAvailable !== false && svc.is_available !== false);
    const res = await ArchitectService.updateService(svc.id, {
      providerId: provider?.id,
      isAvailable: nextAvail
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update availability.', { title: 'Error' });
      return;
    }
    await loadPortal(true);
  };

  const handleDeleteService = (svc: ServiceListing) => {
    void confirmAction({
      title: 'Delete architectural offering?',
      itemName: svc.title,
      description: 'Existing client enquiries or proposals linked to this offering will remain intact.',
      confirmLabel: 'Delete Service',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Offering Deleted',
      successMessage: `"${svc.title}" was removed.`,
      onConfirm: async () => {
        const res = await ArchitectService.deleteService(svc.id, provider?.id);
        if (!res.success) throw new Error(res.error || 'Unable to delete service.');
        await loadPortal(true);
      }
    });
  };

  // ==============================================================
  // Portfolio Handlers
  // ==============================================================
  const openCreatePortfolio = () => {
    setEditingPortfolioItem(null);
    setSessionPortfolioUploadedIds([]);
    setPortfolioForm({
      title: '',
      description: '',
      projectCategory: 'residential',
      itemType: 'photo',
      serviceListingId: '',
      locationLabel: '',
      areaSqm: '',
      completionYear: '',
      designNotes: '',
      isPublished: false, // Default to private draft until architect explicitly publishes
      imageUrl: '',
      imagekitFileId: '',
      imagekitFilePath: ''
    });
    setIsPortfolioModalOpen(true);
  };

  const openEditPortfolio = (item: ArchitectPortfolioItem) => {
    setEditingPortfolioItem(item);
    setSessionPortfolioUploadedIds([]);
    setPortfolioForm({
      title: item.title || '',
      description: item.description || '',
      projectCategory: item.projectCategory || 'residential',
      itemType: item.itemType || 'photo',
      serviceListingId: item.serviceListingId || '',
      locationLabel: item.locationLabel || '',
      areaSqm: item.areaSqm != null ? String(item.areaSqm) : '',
      completionYear: item.completionYear || '',
      designNotes: item.designNotes || '',
      isPublished: item.isPublished === true,
      imageUrl: item.imageUrl || '',
      imagekitFileId: item.imagekitFileId || '',
      imagekitFilePath: item.imagekitFilePath || ''
    });
    setIsPortfolioModalOpen(true);
  };

  const closePortfolioModalWithCleanup = async () => {
    if (sessionPortfolioUploadedIds.length > 0) {
      await ImageKitService.cleanupFiles(sessionPortfolioUploadedIds, { providerId: provider?.id });
    }
    setSessionPortfolioUploadedIds([]);
    setIsPortfolioModalOpen(false);
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolioForm.title.trim() || !portfolioForm.imageUrl.trim()) {
      toast.error('Project title and an uploaded photo, drawing, or plan are required.', { title: 'Missing Fields' });
      return;
    }

    setIsSavingPortfolio(true);
    const payload = {
      providerId: provider?.id,
      title: portfolioForm.title.trim(),
      description: portfolioForm.description.trim(),
      projectCategory: portfolioForm.projectCategory,
      itemType: portfolioForm.itemType,
      serviceListingId: portfolioForm.serviceListingId || null,
      locationLabel: portfolioForm.locationLabel.trim() || null,
      areaSqm: portfolioForm.areaSqm ? Number(portfolioForm.areaSqm) : null,
      completionYear: portfolioForm.completionYear.trim() || null,
      designNotes: portfolioForm.designNotes.trim() || null,
      isPublished: portfolioForm.isPublished,
      imageUrl: portfolioForm.imageUrl,
      imagekitFileId: portfolioForm.imagekitFileId || null,
      imagekitFilePath: portfolioForm.imagekitFilePath || null
    };

    const res = editingPortfolioItem
      ? await ArchitectService.updatePortfolioItem(editingPortfolioItem.id, payload)
      : await ArchitectService.createPortfolioItem(payload);

    setIsSavingPortfolio(false);
    if (!res.success) {
      toast.error(res.error || 'Unable to save portfolio project.', { title: 'Save Failed' });
      return;
    }

    const usedId = portfolioForm.imagekitFileId;
    const orphanIds = sessionPortfolioUploadedIds.filter((id) => id !== usedId);
    if (orphanIds.length > 0) {
      await ImageKitService.cleanupFiles(orphanIds, { providerId: provider?.id });
    }
    setSessionPortfolioUploadedIds([]);
    setIsPortfolioModalOpen(false);
    toast.success(
      portfolioForm.isPublished
        ? 'Portfolio item saved and visible publicly.'
        : 'Portfolio item saved as a private draft (not visible publicly).',
      { title: 'Portfolio Updated' }
    );
    await loadPortal(true);
  };

  const handleTogglePortfolioVisibility = async (item: ArchitectPortfolioItem) => {
    const nextPublished = !item.isPublished;
    const res = await ArchitectService.updatePortfolioItem(item.id, {
      providerId: provider?.id,
      isPublished: nextPublished
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update visibility.', { title: 'Update Failed' });
      return;
    }
    toast.success(
      nextPublished ? `"${item.title}" is now publicly visible.` : `"${item.title}" moved to Private Drafts.`,
      { title: 'Visibility Updated' }
    );
    await loadPortal(true);
  };

  const handleDeletePortfolio = (item: ArchitectPortfolioItem) => {
    void confirmAction({
      title: 'Delete portfolio item?',
      itemName: item.title,
      description: 'This permanently removes the portfolio entry and cleans up its stored media.',
      confirmLabel: 'Delete Item',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Deleted',
      successMessage: `"${item.title}" was deleted from your portfolio.`,
      onConfirm: async () => {
        const res = await ArchitectService.deletePortfolioItem(item.id, provider?.id);
        if (!res.success) throw new Error(res.error || 'Could not delete portfolio project.');
        await loadPortal(true);
      }
    });
  };

  // ==============================================================
  // Enquiries & Messaging Handlers
  // ==============================================================
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || !messageDraft.trim()) return;
    setIsSendingMessage(true);
    const res = await ArchitectService.sendEnquiryMessage(
      selectedEnquiry.id,
      messageDraft.trim(),
      provider?.id
    );
    setIsSendingMessage(false);
    if (!res.success) {
      toast.error(res.error || 'Could not send message.', { title: 'Message Failed' });
      return;
    }
    setMessageDraft('');
    await loadPortal(true);
  };

  const handleUpdateEnquiryStatus = async (bookingId: string, nextStatus: ArchitectProjectStatus) => {
    const res = await ArchitectService.updateEnquiryStatus(bookingId, {
      providerId: provider?.id,
      status: nextStatus
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update project status.', {
        title: res.errorType === 'approval_required' ? 'Client Acceptance Required' : 'Update Blocked'
      });
      return;
    }
    toast.success(`Project status updated to ${STATUS_LABEL_MAP[nextStatus] || nextStatus}.`, {
      title: 'Status Updated'
    });
    await loadPortal(true);
  };

  // ==============================================================
  // Consultations Handlers
  // ==============================================================
  const openCreateConsultation = (fromEnquiry?: ArchitectEnquiryProject | null) => {
    setEditingConsultation(null);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    setConsultationForm({
      bookingId: fromEnquiry?.id || '',
      serviceListingId: fromEnquiry?.serviceId || '',
      clientName: fromEnquiry?.customerName || '',
      clientPhone: fromEnquiry?.customerPhone || '',
      clientEmail: fromEnquiry?.customerEmail || '',
      consultationMode: 'video',
      scheduledDate: fromEnquiry?.siteVisitDate?.slice(0, 10) || tomorrow,
      scheduledTime: '10:00',
      durationMinutes: String(profileForm.consultationDurationMinutes || 60),
      locationOrLink: fromEnquiry?.address || '',
      agenda: fromEnquiry?.serviceTitle ? `Consultation regarding ${fromEnquiry.serviceTitle}` : '',
      providerNotes: '',
      status: 'confirmed'
    });
    setIsConsultationModalOpen(true);
  };

  const openEditConsultation = (c: ArchitectConsultation) => {
    setEditingConsultation(c);
    setConsultationForm({
      bookingId: c.bookingId || '',
      serviceListingId: c.serviceListingId || '',
      clientName: c.clientName || '',
      clientPhone: c.clientPhone || '',
      clientEmail: c.clientEmail || '',
      consultationMode: c.consultationMode || 'video',
      scheduledDate: c.scheduledDate ? c.scheduledDate.slice(0, 10) : '',
      scheduledTime: c.scheduledTime || '10:00',
      durationMinutes: String(c.durationMinutes || 60),
      locationOrLink: c.locationOrLink || '',
      agenda: c.agenda || '',
      providerNotes: c.providerNotes || '',
      status: c.status || 'confirmed'
    });
    setIsConsultationModalOpen(true);
  };

  const handleSaveConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultationForm.clientName.trim() || !consultationForm.scheduledDate || !consultationForm.scheduledTime) {
      toast.error('Client name, date, and time are required.', { title: 'Missing Fields' });
      return;
    }
    setIsSavingConsultation(true);
    const payload = {
      providerId: provider?.id,
      bookingId: consultationForm.bookingId || null,
      serviceListingId: consultationForm.serviceListingId || null,
      clientName: consultationForm.clientName.trim(),
      clientPhone: consultationForm.clientPhone.trim() || null,
      clientEmail: consultationForm.clientEmail.trim() || null,
      consultationMode: consultationForm.consultationMode,
      scheduledDate: consultationForm.scheduledDate,
      scheduledTime: consultationForm.scheduledTime,
      durationMinutes: Number(consultationForm.durationMinutes) || 60,
      locationOrLink: consultationForm.locationOrLink.trim() || null,
      agenda: consultationForm.agenda.trim() || null,
      providerNotes: consultationForm.providerNotes.trim() || null,
      status: consultationForm.status
    };

    const res = editingConsultation
      ? await ArchitectService.updateConsultation(editingConsultation.id, payload)
      : await ArchitectService.createConsultation(payload);

    setIsSavingConsultation(false);
    if (!res.success) {
      toast.error(res.error || 'Could not save consultation.', { title: 'Save Failed' });
      return;
    }
    setIsConsultationModalOpen(false);
    toast.success(
      editingConsultation ? 'Consultation schedule updated.' : 'Consultation booked.',
      { title: 'Consultation Saved' }
    );
    await loadPortal(true);
  };

  const handleQuickConsultationStatus = async (c: ArchitectConsultation, status: ArchitectConsultationStatus) => {
    const res = await ArchitectService.updateConsultation(c.id, {
      providerId: provider?.id,
      status
    });
    if (!res.success) {
      toast.error(res.error || 'Unable to update consultation.', { title: 'Update Failed' });
      return;
    }
    toast.success(`Consultation marked as ${status}.`, { title: 'Updated' });
    await loadPortal(true);
  };

  const handleDeleteConsultation = (c: ArchitectConsultation) => {
    void confirmAction({
      title: 'Delete consultation booking?',
      itemName: `${c.clientName} · ${c.scheduledDate}`,
      description: 'This permanently deletes the consultation booking record.',
      confirmLabel: 'Delete Booking',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Consultation Removed',
      successMessage: 'Consultation booking was deleted.',
      onConfirm: async () => {
        const res = await ArchitectService.deleteConsultation(c.id, provider?.id);
        if (!res.success) throw new Error(res.error || 'Unable to delete consultation.');
        await loadPortal(true);
      }
    });
  };

  // ==============================================================
  // Proposal Handlers
  // ==============================================================
  const handleSaveOrSendProposal = async (action: 'save_draft' | 'send_to_client') => {
    if (!selectedEnquiry) return;
    if (!proposalForm.scopeOfWork.trim()) {
      toast.error('Please outline the architectural scope of work.', { title: 'Scope Required' });
      return;
    }
    const deliverables = proposalForm.deliverablesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (deliverables.length === 0) {
      toast.error('Include at least one deliverable line.', { title: 'Deliverables Required' });
      return;
    }

    setIsSavingProposal(true);
    const res = await ArchitectService.saveOrSendProposal(selectedEnquiry.id, {
      providerId: provider?.id,
      proposalId: proposalForm.proposalId || undefined,
      title: proposalForm.title.trim() || `Architectural Proposal — ${selectedEnquiry.customerName}`,
      scopeOfWork: proposalForm.scopeOfWork.trim(),
      deliverables,
      feeBreakdown: proposalForm.feeBreakdown,
      feeEstimate: proposalCalculatedTotal,
      currency: proposalForm.currency || currency,
      estimatedTimeline: proposalForm.estimatedTimeline.trim() || null,
      termsAndConditions: proposalForm.termsAndConditions.trim() || null,
      validUntil: proposalForm.validUntil || null,
      action
    });
    setIsSavingProposal(false);

    if (!res.success) {
      toast.error(res.error || 'Could not save proposal.', { title: 'Proposal Failed' });
      return;
    }

    toast.success(
      action === 'send_to_client'
        ? 'Proposal sent to the client for review and formal acceptance.'
        : 'Proposal draft saved privately (not visible to client until sent).',
      { title: action === 'send_to_client' ? 'Proposal Sent' : 'Draft Saved' }
    );
    await loadPortal(true);
  };

  // ==============================================================
  // Project Milestone Handlers
  // ==============================================================
  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    if (!milestoneForm.title.trim()) {
      toast.error('Milestone title is required.', { title: 'Title Required' });
      return;
    }
    setIsSavingMilestone(true);
    const payload = {
      providerId: provider?.id,
      title: milestoneForm.title.trim(),
      stageName: milestoneForm.stageName.trim() || null,
      dueDate: milestoneForm.dueDate || null,
      description: milestoneForm.description.trim() || null,
      status: milestoneForm.status,
      sortOrder: Number(milestoneForm.sortOrder) || 1
    };

    const res = milestoneForm.editingId
      ? await ArchitectService.updateMilestone(selectedProject.id, milestoneForm.editingId, payload)
      : await ArchitectService.createMilestone(selectedProject.id, payload);

    setIsSavingMilestone(false);
    if (!res.success) {
      toast.error(res.error || 'Could not save milestone.', { title: 'Save Failed' });
      return;
    }

    setMilestoneForm({
      editingId: '',
      title: '',
      stageName: 'Concept Design & Massing',
      dueDate: '',
      description: '',
      status: 'pending',
      sortOrder: String((selectedProject.milestones?.length || 0) + 1)
    });
    toast.success('Project milestone saved.', { title: 'Milestone Updated' });
    await loadPortal(true);
  };

  const handleMilestoneStatusChange = async (
    bookingId: string,
    milestone: ArchitectProjectMilestone,
    status: ArchitectMilestoneStatus
  ) => {
    const res = await ArchitectService.updateMilestone(bookingId, milestone.id, {
      providerId: provider?.id,
      status
    });
    if (!res.success) {
      toast.error(res.error || 'Could not update milestone status.', { title: 'Error' });
      return;
    }
    await loadPortal(true);
  };

  const handleDeleteMilestone = (bookingId: string, milestone: ArchitectProjectMilestone) => {
    void confirmAction({
      title: 'Delete project milestone?',
      itemName: milestone.title,
      description: 'This removes the milestone from the project tracker.',
      confirmLabel: 'Delete Milestone',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Removed',
      successMessage: `"${milestone.title}" was deleted.`,
      onConfirm: async () => {
        const res = await ArchitectService.deleteMilestone(bookingId, milestone.id, provider?.id);
        if (!res.success) throw new Error(res.error || 'Could not delete milestone.');
        await loadPortal(true);
      }
    });
  };

  // ==============================================================
  // Private Documents Handlers
  // ==============================================================
  const openCreateDocumentModal = (preselectedBookingId?: string) => {
    setSessionDocUploadedIds([]);
    setDocForm({
      bookingId: preselectedBookingId || selectedProjectId || enquiries[0]?.id || '',
      title: '',
      documentType: 'drawing',
      versionLabel: 'v1.0',
      notes: '',
      isSharedWithClient: true,
      fileName: '',
      fileUrl: '',
      imagekitFileId: '',
      imagekitFilePath: '',
      mimeType: '',
      fileSize: 0
    });
    setIsDocModalOpen(true);
  };

  const closeDocModalWithCleanup = async () => {
    if (sessionDocUploadedIds.length > 0) {
      await ImageKitService.cleanupFiles(sessionDocUploadedIds, { providerId: provider?.id });
    }
    setSessionDocUploadedIds([]);
    setIsDocModalOpen(false);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.bookingId || !docForm.title.trim() || !docForm.fileUrl.trim()) {
      toast.error('Please select a project, enter a document title, and upload a file.', {
        title: 'Missing Fields'
      });
      return;
    }

    setIsSavingDoc(true);
    const res = await ArchitectService.uploadProjectDocument(docForm.bookingId, {
      providerId: provider?.id,
      title: docForm.title.trim(),
      documentType: docForm.documentType,
      versionLabel: docForm.versionLabel.trim() || 'v1.0',
      notes: docForm.notes.trim() || null,
      isSharedWithClient: docForm.isSharedWithClient,
      fileName: docForm.fileName || docForm.title.trim(),
      fileUrl: docForm.fileUrl,
      imagekitFileId: docForm.imagekitFileId || null,
      imagekitFilePath: docForm.imagekitFilePath || null,
      mimeType: docForm.mimeType || null,
      fileSize: docForm.fileSize || null
    });
    setIsSavingDoc(false);

    if (!res.success) {
      toast.error(res.error || 'Could not attach document.', { title: 'Save Failed' });
      return;
    }

    const usedId = docForm.imagekitFileId;
    const orphanIds = sessionDocUploadedIds.filter((id) => id !== usedId);
    if (orphanIds.length > 0) {
      await ImageKitService.cleanupFiles(orphanIds, { providerId: provider?.id });
    }
    setSessionDocUploadedIds([]);
    setIsDocModalOpen(false);
    toast.success('Private project document stored and participant permissions applied.', {
      title: 'Document Attached'
    });
    await loadPortal(true);
  };

  const handleToggleShareDoc = async (doc: ArchitectProjectDocument) => {
    const res = await ArchitectService.updateProjectDocument(doc.bookingId, doc.id, {
      providerId: provider?.id,
      isSharedWithClient: !doc.isSharedWithClient
    });
    if (!res.success) {
      toast.error(res.error || 'Unable to update sharing permission.', { title: 'Error' });
      return;
    }
    toast.success(
      !doc.isSharedWithClient ? 'Shared with assigned client.' : 'Restricted to architect studio only.',
      { title: 'Sharing Updated' }
    );
    await loadPortal(true);
  };

  const handleDeleteDoc = (doc: ArchitectProjectDocument) => {
    void confirmAction({
      title: 'Delete project document?',
      itemName: doc.title,
      description: 'This permanently deletes the document record and removes its stored file.',
      confirmLabel: 'Delete Document',
      cancelLabel: 'Cancel',
      tone: 'danger',
      successTitle: 'Document Removed',
      successMessage: `"${doc.title}" was deleted.`,
      onConfirm: async () => {
        const res = await ArchitectService.deleteProjectDocument(doc.bookingId, doc.id, provider?.id);
        if (!res.success) throw new Error(res.error || 'Unable to delete document.');
        await loadPortal(true);
      }
    });
  };

  // ==============================================================
  // Profile & Consultation Availability Save Handler
  // ==============================================================
  const handleSaveProfileAndAvailability = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingProfile(true);
    const res = await ArchitectService.updateProfile({
      providerId: provider?.id,
      businessName: profileForm.businessName.trim(),
      contactPerson: profileForm.contactPerson.trim(),
      phone: profileForm.phone.trim(),
      whatsappNumber: profileForm.whatsappNumber.trim(),
      email: profileForm.email.trim(),
      city: profileForm.city.trim(),
      address: profileForm.address.trim(),
      latitude: profileForm.latitude,
      longitude: profileForm.longitude,
      formattedAddress: profileForm.formattedAddress || profileForm.address,
      placeId: profileForm.placeId,
      serviceRadiusKm: Number(profileForm.serviceRadiusKm) || 25,
      workingHours: profileForm.workingHours.trim(),
      serviceAreas: profileForm.serviceAreas.trim(),
      professionalRegistrationNo: profileForm.professionalRegistrationNo.trim(),
      studioCredentialsNote: profileForm.studioCredentialsNote.trim(),
      designSpecialties: profileForm.designSpecialties,
      architecturalStages: profileForm.architecturalStages,
      permitAssistanceScope: profileForm.permitAssistanceScope.trim(),
      consultationFee: profileForm.consultationFee !== '' ? Number(profileForm.consultationFee) : null,
      consultationDurationMinutes: Number(profileForm.consultationDurationMinutes) || 60,
      consultationModes: profileForm.consultationModes,
      consultationAvailability: {
        weeklySlots: profileForm.weeklySlots,
        advanceNoticeDays: Number(profileForm.advanceNoticeDays) || 1,
        bookingNotes: profileForm.bookingNotes.trim(),
        acceptingNewConsultations: profileForm.acceptingNewConsultations
      },
      contactPreference: profileForm.contactPreference,
      teamSize: Number(profileForm.teamSize) || 1,
      portfolioNotes: profileForm.portfolioNotes.trim(),
      description: profileForm.description.trim(),
      nativeCurrency: profileForm.nativeCurrency,
      siteVisitAvailable: profileForm.siteVisitAvailable,
      isOnline: profileForm.isOnline
    });
    setIsSavingProfile(false);

    if (!res.success) {
      toast.error(res.error || 'Unable to save studio settings.', { title: 'Save Failed' });
      return;
    }
    toast.success('Studio profile and consultation availability saved.', { title: 'Studio Updated' });
    await loadPortal(true);
  };

  // Filtered lists
  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        String(s.subcategory || '').toLowerCase().includes(q) ||
        String(s.description || '').toLowerCase().includes(q)
    );
  }, [services, serviceSearch]);

  const filteredPortfolio = useMemo(() => {
    return portfolio.filter((item) => {
      if (portfolioVisibilityFilter === 'public' && !item.isPublished) return false;
      if (portfolioVisibilityFilter === 'private' && item.isPublished) return false;
      if (portfolioTypeFilter !== 'all' && item.itemType !== portfolioTypeFilter) return false;
      return true;
    });
  }, [portfolio, portfolioVisibilityFilter, portfolioTypeFilter]);

  const filteredEnquiries = useMemo(() => {
    const q = enquirySearch.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (enquiryFilter !== 'all' && e.workflowStatus !== enquiryFilter) return false;
      if (!q) return true;
      return (
        e.customerName.toLowerCase().includes(q) ||
        String(e.projectTitle || '').toLowerCase().includes(q) ||
        String(e.serviceTitle || '').toLowerCase().includes(q) ||
        String(e.address || '').toLowerCase().includes(q)
      );
    });
  }, [enquiries, enquiryFilter, enquirySearch]);

  const filteredConsultations = useMemo(() => {
    if (consultationFilter === 'all') return consultations;
    return consultations.filter((c) => c.status === consultationFilter);
  }, [consultations, consultationFilter]);

  const filteredProjects = useMemo(() => {
    return enquiries.filter((e) => {
      if (projectFilter === 'active') {
        return ['accepted', 'in_progress', 'awaiting_client_feedback'].includes(e.workflowStatus);
      }
      if (projectFilter === 'awaiting') {
        return ['requested', 'proposed'].includes(e.workflowStatus);
      }
      if (projectFilter === 'completed') {
        return e.workflowStatus === 'completed';
      }
      return true;
    });
  }, [enquiries, projectFilter]);

  const filteredDocuments = useMemo(() => {
    if (docProjectFilter === 'all') return documents;
    return documents.filter((d) => d.bookingId === docProjectFilter);
  }, [documents, docProjectFilter]);

  const enquiriesById = useMemo(() => new Map(enquiries.map((e) => [e.id, e])), [enquiries]);

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto py-16 px-4 text-center space-y-3 text-[#31372B]">
        <Loader2 className="w-7 h-7 animate-spin text-[#C93B2B] mx-auto" />
        <p className="text-xs font-medium text-[#5C6355]">
          Loading Chartered Architect &amp; Design Studio Console...
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto my-6 space-y-5 text-[#31372B] pb-16">
      {/* Studio Header */}
      <div className="findora-glass rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-xs font-semibold text-[#C93B2B]">
            <Compass className="w-4 h-4 shrink-0" />
            <span>Chartered Architect &amp; Design Studio Console</span>
            {tradeDetails?.professionalRegistrationNo && (
              <>
                <span className="text-[#31372B]/25">·</span>
                <span className="font-mono text-[#5C6355]" title="Provider-supplied identifier; not independently verified by Findora">
                  Reg: {tradeDetails.professionalRegistrationNo} (Unverified)
                </span>
              </>
            )}
          </div>
          <h1 className="font-editorial text-2xl font-bold text-[#31372B] truncate">
            {provider?.businessName || provider?.name || 'Architecture & Design Studio'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6355]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#C93B2B]" />
              <span>{provider?.city || 'Sri Lanka'}</span>
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">Radius {provider?.serviceRadiusKm ?? 25} km</span>
            <span>·</span>
            <span className="font-mono tabular-nums">{currency}</span>
            <span>·</span>
            <span className={provider?.isOnline !== false ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
              {provider?.isOnline !== false ? 'Accepting Enquiries' : 'Studio Paused'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleOnline()}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              provider?.isOnline !== false
                ? 'bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20'
                : 'bg-amber-500/12 text-amber-800 hover:bg-amber-500/20'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{provider?.isOnline !== false ? 'Live for Enquiries' : 'Paused'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadPortal(true)}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer whitespace-nowrap shrink-0"
          >
            Marketplace
          </button>
          <button
            type="button"
            onClick={signOut}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary text-[#5C6355] hover:text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 flex overflow-x-auto no-scrollbar gap-1.5 text-xs font-semibold">
        {[
          { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
          { id: 'services' as const, label: `Services (${services.length})`, icon: Layers },
          { id: 'portfolio' as const, label: `Portfolio (${portfolio.length})`, icon: Images },
          { id: 'enquiries' as const, label: `Enquiries (${enquiries.length})`, icon: Inbox },
          { id: 'consultations' as const, label: `Consultations (${consultations.length})`, icon: CalendarClock },
          { id: 'proposals' as const, label: `Proposals (${proposals.length})`, icon: FileSpreadsheet },
          { id: 'projects' as const, label: `Projects (${metrics.activeProjects})`, icon: FolderKanban },
          { id: 'documents' as const, label: `Documents (${documents.length})`, icon: FileText },
          { id: 'profile' as const, label: 'Studio Profile', icon: SlidersHorizontal }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] py-2 px-3.5 rounded-xl whitespace-nowrap shrink-0 transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm'
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {!provider ? (
        <SectionLoadError
          title="Studio Data Unavailable"
          message={loadError || FRIENDLY_LISTINGS_ERROR}
          onRetry={() => void loadPortal(false)}
        />
      ) : (
        <>
      {/* ==============================================================
          TAB 1: OVERVIEW
      ============================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {(sectionErrors.provider || sectionErrors.details) && (
            <div
              role="alert"
              className="findora-glass rounded-2xl bg-amber-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Some practice profile details are temporarily unavailable.</span>{' '}
                  <span className="text-amber-800">{sectionErrors.provider || sectionErrors.details}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadPortal(true)}
                className="px-3 py-1.5 glass-btn-secondary rounded-lg text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {/* Core Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-medium text-[#5C6355]">Open Client Enquiries</span>
              <div className="font-editorial text-2xl font-bold text-[#31372B] tabular-nums">
                {sectionErrors.enquiries ? '—' : metrics.openEnquiries}
              </div>
              {sectionErrors.enquiries ? (
                <div className="text-[11px] font-medium text-red-700">Unavailable</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('enquiries')}
                  className="text-[11px] font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Review enquiries &rarr;
                </button>
              )}
            </div>
            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-medium text-[#5C6355]">Upcoming Consultations</span>
              <div className="font-editorial text-2xl font-bold text-[#31372B] tabular-nums">
                {sectionErrors.consultations ? '—' : metrics.upcomingConsultations}
              </div>
              {sectionErrors.consultations ? (
                <div className="text-[11px] font-medium text-red-700">Unavailable</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('consultations')}
                  className="text-[11px] font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Manage schedule &rarr;
                </button>
              )}
            </div>
            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-medium text-[#5C6355]">Proposals Awaiting Client</span>
              <div className="font-editorial text-2xl font-bold text-[#31372B] tabular-nums">
                {sectionErrors.proposals ? '—' : metrics.proposalsAwaitingResponse}
              </div>
              {sectionErrors.proposals ? (
                <div className="text-[11px] font-medium text-red-700">Unavailable</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('proposals')}
                  className="text-[11px] font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Open proposals &rarr;
                </button>
              )}
            </div>
            <div className="p-5 glass-surface rounded-2xl space-y-1">
              <span className="text-xs font-medium text-[#5C6355]">Active Design Projects</span>
              <div className="font-editorial text-2xl font-bold text-[#C93B2B] tabular-nums">
                {sectionErrors.projects && sectionErrors.enquiries ? '—' : metrics.activeProjects}
              </div>
              {sectionErrors.projects && sectionErrors.enquiries ? (
                <div className="text-[11px] font-medium text-red-700">Unavailable</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('projects')}
                  className="text-[11px] font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Track milestones &rarr;
                </button>
              )}
            </div>
          </div>

          {/* Portfolio & Practice Health Bar */}
          <div className="findora-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-[#5C6355]">
              <span>
                Active Offerings:{' '}
                <strong className="font-mono text-[#31372B] tabular-nums">
                  {sectionErrors.services ? 'Unavailable' : metrics.activeServices}
                </strong>
              </span>
              <span>·</span>
              <span>
                Public Portfolio:{' '}
                <strong className="font-mono text-[#31372B] tabular-nums">
                  {sectionErrors.portfolio ? 'Unavailable' : metrics.publicPortfolioCount}
                </strong>
              </span>
              <span>·</span>
              <span>
                Private Drafts:{' '}
                <strong className="font-mono text-[#31372B] tabular-nums">
                  {sectionErrors.portfolio ? 'Unavailable' : metrics.privatePortfolioCount}
                </strong>
              </span>
              <span>·</span>
              <span>
                Client-Shared Files:{' '}
                <strong className="font-mono text-[#31372B] tabular-nums">
                  {sectionErrors.documents ? 'Unavailable' : metrics.sharedDocumentsCount}
                </strong>
              </span>
              <span>·</span>
              <span>
                Completed Projects:{' '}
                <strong className="font-mono text-[#31372B] tabular-nums">
                  {sectionErrors.projects && sectionErrors.enquiries ? 'Unavailable' : metrics.completedProjects}
                </strong>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openCreateService}
                className="min-h-[38px] px-3.5 py-1.5 findora-btn-coral rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Service</span>
              </button>
              <button
                type="button"
                onClick={openCreatePortfolio}
                className="min-h-[38px] px-3.5 py-1.5 glass-btn-secondary text-[#31372B] rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Images className="w-3.5 h-3.5 text-[#C93B2B]" />
                <span>Upload Drawing / Photo</span>
              </button>
            </div>
          </div>

          {/* Two-Column Overview Lists */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="findora-glass rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-1">
                <h2 className="font-editorial text-base font-bold text-[#31372B]">Recent Client Enquiries</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('enquiries')}
                  className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  View all &rarr;
                </button>
              </div>
              {enquiries.length === 0 ? (
                sectionErrors.enquiries ? (
                  <SectionLoadError
                    compact
                    title="Enquiries Unavailable"
                    message={sectionErrors.enquiries}
                    onRetry={() => void loadPortal(true)}
                  />
                ) : (
                  <p className="text-xs text-[#5C6355] py-6 text-center">
                    No client enquiries received yet. Ensure your service offerings and public portfolio items are published.
                  </p>
                )
              ) : (
                <div className="space-y-3">
                  {enquiries.slice(0, 4).map((enq) => (
                    <div
                      key={enq.id}
                      className="p-3.5 glass-surface rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#31372B] truncate">
                          {enq.projectTitle || enq.serviceTitle || 'Architectural Enquiry'}
                        </div>
                        <div className="text-[11px] text-[#5C6355] truncate">
                          {enq.customerName} · {enq.address || 'Location TBC'} · {STATUS_LABEL_MAP[enq.workflowStatus] || enq.workflowStatus}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEnquiryId(enq.id);
                          setActiveTab('enquiries');
                        }}
                        className="px-3 py-1.5 glass-btn-secondary rounded-lg font-semibold text-[#31372B] shrink-0 cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="findora-glass rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-1">
                <h2 className="font-editorial text-base font-bold text-[#31372B]">Consultation Schedule</h2>
                <button
                  type="button"
                  onClick={() => openCreateConsultation(null)}
                  className="text-xs font-semibold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  + Schedule &rarr;
                </button>
              </div>
              {consultations.length === 0 ? (
                sectionErrors.consultations ? (
                  <SectionLoadError
                    compact
                    title="Consultations Unavailable"
                    message={sectionErrors.consultations}
                    onRetry={() => void loadPortal(true)}
                  />
                ) : (
                  <p className="text-xs text-[#5C6355] py-6 text-center">
                    No consultations scheduled yet. Book a video, studio, or site-visit consultation with a client.
                  </p>
                )
              ) : (
                <div className="space-y-3">
                  {consultations.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 glass-surface rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#31372B] truncate">{c.clientName}</div>
                        <div className="text-[11px] text-[#5C6355] font-mono tabular-nums truncate">
                          {c.scheduledDate} · {c.scheduledTime} · {c.consultationMode.replace('_', ' ')} · {c.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('consultations')}
                        className="px-3 py-1.5 glass-btn-secondary rounded-lg font-semibold text-[#31372B] shrink-0 cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Transparent Practice & Compliance Disclosure */}
          <div className="glass-surface rounded-2xl p-4 text-xs text-[#5C6355] flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#C93B2B] shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <div className="font-bold text-[#31372B]">Practice Disclosure &amp; Regulatory Accuracy</div>
              <p>
                Findora displays studio registration numbers, credentials notes, and permit-assistance scopes as provided by your practice. Approval on Findora does not verify statutory architectural board licensure or regulatory compliance unless independently verified by official authorities, and permit assistance does not guarantee municipal council approval.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 2: SERVICE LISTINGS
      ============================================================== */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Search architectural consultations, house plans, permit packs..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 glass-input rounded-xl text-xs"
              />
            </div>
            <button
              type="button"
              onClick={openCreateService}
              className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Architectural Service</span>
            </button>
          </div>

          {filteredServices.length === 0 ? (
            sectionErrors.services && services.length === 0 ? (
              <SectionLoadError
                title="Architectural Services Unavailable"
                message={sectionErrors.services}
                onRetry={() => void loadPortal(true)}
              />
            ) : (
              <div className="findora-glass rounded-3xl p-10 text-center space-y-3 text-xs text-[#5C6355]">
                <Layers className="w-8 h-8 mx-auto text-[#C93B2B]/60" />
                <div className="font-editorial font-bold text-base text-[#31372B]">No architectural service offerings yet</div>
                <p className="max-w-md mx-auto">
                  Publish offerings such as initial consultations, residential floor plans, interior design concepts, renovation packages, or council permit drawing assistance.
                </p>
                <button
                  type="button"
                  onClick={openCreateService}
                  className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl font-semibold cursor-pointer whitespace-nowrap"
                >
                  Create First Offering
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredServices.map((svc) => {
                const isAvail = svc.isAvailable !== false && svc.is_available !== false;
                const attrs = (svc.attributes || {}) as Record<string, any>;
                const isPermit = String(svc.subcategory || '').toLowerCase() === 'permit_assistance';
                return (
                  <div
                    key={svc.id}
                    className="findora-glass glass-card-hover rounded-2xl p-5 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        {svc.imageUrl || svc.image_url ? (
                          <img
                            src={svc.imageUrl || svc.image_url}
                            alt={svc.title}
                            referrerPolicy="no-referrer"
                            className="w-20 h-16 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-16 rounded-xl bg-gradient-to-br from-[#F6F4F1] to-[#E8DEC8]/60 flex items-center justify-center text-[#C93B2B] shrink-0">
                            <Compass className="w-6 h-6" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold text-[#C93B2B] capitalize">
                            {String(svc.subcategory || 'architectural_service').replace(/_/g, ' ')}
                          </div>
                          <h3 className="text-sm font-bold text-[#31372B] truncate">{svc.title}</h3>
                          <div className="text-xs font-mono font-bold text-[#31372B] tabular-nums mt-0.5">
                            {svc.basePrice > 0
                              ? `${formatMoney(svc.basePrice, svc.currency || currency)}${svc.unit ? ` / ${svc.unit}` : ''}`
                              : 'Custom Proposal / Estimate'}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-[#5C6355] line-clamp-2">{svc.description}</p>

                      <div className="text-[11px] text-[#5C6355] flex flex-wrap gap-x-2 gap-y-1">
                        {attrs.architecturalStage && <span>Stage: {attrs.architecturalStage}</span>}
                        {attrs.revisionRounds != null && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{attrs.revisionRounds} revisions</span>
                          </>
                        )}
                        {svc.estimatedDurationText && (
                          <>
                            <span>·</span>
                            <span>{svc.estimatedDurationText}</span>
                          </>
                        )}
                        <span>·</span>
                        <span className={isAvail ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                          {isAvail ? 'Published' : 'Hidden'}
                        </span>
                      </div>

                      {isPermit && (
                        <div className="p-2.5 bg-amber-500/12 rounded-xl text-[11px] text-amber-900">
                          Permit preparation and submission support does not guarantee municipal council approval or statutory compliance sign-off.
                        </div>
                      )}
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => void handleToggleServiceAvailable(svc)}
                        className="px-3 py-1.5 glass-btn-secondary rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {isAvail ? 'Pause Listing' : 'Publish Listing'}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditService(svc)}
                          className="px-3 py-1.5 glass-btn-secondary rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5 text-[#C93B2B]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteService(svc)}
                          className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          TAB 3: PORTFOLIO (PUBLIC VS PRIVATE VISIBILITY CONTROL)
      ============================================================== */}
      {activeTab === 'portfolio' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-base font-bold text-[#31372B]">Architectural Portfolio &amp; Design Samples</h2>
                <p className="text-xs text-[#5C6355]">
                  Upload genuine photos, floor plans, elevations, architectural drawings, and 3D renders. Only items marked <strong>Public</strong> appear on your public service pages; private drafts remain strictly internal.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreatePortfolio}
                className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Portfolio Work</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
              {(['all', 'public', 'private'] as const).map((vis) => (
                <button
                  key={vis}
                  type="button"
                  onClick={() => setPortfolioVisibilityFilter(vis)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl font-semibold cursor-pointer capitalize whitespace-nowrap transition-colors ${
                    portfolioVisibilityFilter === vis
                      ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                      : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  {vis === 'all' ? 'All Items' : vis === 'public' ? 'Public Portfolio' : 'Private Drafts'}
                </button>
              ))}

              <select
                value={portfolioTypeFilter}
                onChange={(e) => setPortfolioTypeFilter(e.target.value)}
                aria-label="Filter portfolio by item type"
                className="min-h-[34px] px-3 py-1 glass-input rounded-xl text-xs font-semibold"
              >
                <option value="all">All Media Types</option>
                {PORTFOLIO_ITEM_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredPortfolio.length === 0 ? (
            sectionErrors.portfolio && portfolio.length === 0 ? (
              <SectionLoadError
                title="Portfolio Unavailable"
                message={sectionErrors.portfolio}
                onRetry={() => void loadPortal(true)}
              />
            ) : (
              <div className="findora-glass rounded-3xl p-10 text-center space-y-3 text-xs text-[#5C6355]">
                <Images className="w-8 h-8 mx-auto text-[#C93B2B]/60" />
                <div className="font-editorial font-bold text-base text-[#31372B]">No architectural portfolio items match this filter</div>
                <p className="max-w-md mx-auto">
                  Add architectural drawings, floor plans, concept renders, or completed photography. New uploads start as private drafts unless you publish them.
                </p>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPortfolio.map((item) => (
                <div
                  key={item.id}
                  className="findora-glass glass-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-4/3 bg-gradient-to-br from-[#F6F4F1] to-[#E8DEC8]/50 relative">
                      <img src={item.imageUrl} alt={item.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                    <div className="p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold capitalize text-[#C93B2B]">
                          {item.itemType.replace(/_/g, ' ')}
                        </span>
                        <span className={item.isPublished ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                          {item.isPublished ? 'Public' : 'Private Draft'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#31372B]">{item.title}</h3>
                      {item.description && (
                        <p className="text-xs text-[#5C6355] line-clamp-2">{item.description}</p>
                      )}
                      <div className="text-[11px] text-[#5C6355] flex flex-wrap gap-x-1.5">
                        <span className="capitalize">{item.projectCategory}</span>
                        {item.locationLabel && (
                          <>
                            <span>·</span>
                            <span>{item.locationLabel}</span>
                          </>
                        )}
                        {item.areaSqm != null && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{item.areaSqm} sqm</span>
                          </>
                        )}
                        {item.completionYear && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{item.completionYear}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FAF7EE]/40">
                    <button
                      type="button"
                      onClick={() => void handleTogglePortfolioVisibility(item)}
                      className="px-2.5 py-1.5 glass-btn-secondary rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {item.isPublished ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-amber-700" />
                          <span>Make Private</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Publish Publicly</span>
                        </>
                      )}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPortfolio(item)}
                        className="p-1.5 glass-btn-secondary rounded-lg cursor-pointer"
                        aria-label={`Edit ${item.title}`}
                      >
                        <Edit className="w-3.5 h-3.5 text-[#C93B2B]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePortfolio(item)}
                        className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-lg cursor-pointer transition-colors"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          TAB 4: CLIENT ENQUIRIES & FOLLOW-UPS
      ============================================================== */}
      {activeTab === 'enquiries' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Enquiry Queue */}
          <div className="lg:col-span-5 findora-glass rounded-3xl p-4 space-y-3">
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#5C6355] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  placeholder="Search client, project title, location..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 glass-input rounded-xl text-xs"
                />
              </div>
              <select
                value={enquiryFilter}
                onChange={(e) => setEnquiryFilter(e.target.value)}
                aria-label="Filter enquiries by status"
                className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl text-xs font-semibold"
              >
                <option value="all">All Enquiry Statuses ({enquiries.length})</option>
                {PROJECT_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {filteredEnquiries.length === 0 ? (
              sectionErrors.enquiries && enquiries.length === 0 ? (
                <SectionLoadError
                  compact
                  title="Enquiries Unavailable"
                  message={sectionErrors.enquiries}
                  onRetry={() => void loadPortal(true)}
                />
              ) : (
                <p className="text-xs text-[#5C6355] py-8 text-center">No client enquiries match this filter.</p>
              )
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {filteredEnquiries.map((enq) => {
                  const active = enq.id === selectedEnquiryId;
                  return (
                    <button
                      key={enq.id}
                      type="button"
                      onClick={() => setSelectedEnquiryId(enq.id)}
                      className={`w-full text-left p-3.5 rounded-xl transition-all cursor-pointer space-y-1 ${
                        active
                          ? 'bg-[#F95C4B]/12 shadow-[0_0_0_2px_#F95C4B]'
                          : 'glass-surface hover:bg-[#FAF7EE]/85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#31372B] truncate">{enq.customerName}</span>
                        <span className="text-[10px] font-mono text-[#C93B2B] font-semibold shrink-0">
                          {STATUS_LABEL_MAP[enq.workflowStatus] || enq.workflowStatus}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#31372B] truncate">
                        {enq.projectTitle || enq.serviceTitle || 'Architectural Inquiry'}
                      </div>
                      <div className="text-[11px] text-[#5C6355] flex flex-wrap gap-x-1.5">
                        <span>{enq.address || 'Location TBC'}</span>
                        {enq.estimatedBudget != null && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{formatMoney(enq.estimatedBudget, enq.currency)}</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Selected Enquiry Workspace */}
          <div className="lg:col-span-7 findora-glass rounded-3xl p-5 space-y-5">
            {!selectedEnquiry ? (
              <div className="py-16 text-center text-xs text-[#5C6355]">
                Select a client enquiry from the queue to review project requirements and respond.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-2">
                  <div>
                    <div className="text-[11px] font-mono text-[#5C6355]">
                      Enquiry #{selectedEnquiry.id.slice(0, 8)} · {new Date(selectedEnquiry.createdAt).toLocaleDateString()}
                    </div>
                    <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                      {selectedEnquiry.projectTitle || selectedEnquiry.serviceTitle || 'Architectural Project Enquiry'}
                    </h2>
                    <div className="text-xs text-[#5C6355] flex flex-wrap gap-x-2 mt-1">
                      <span className="font-semibold text-[#31372B]">{selectedEnquiry.customerName}</span>
                      {selectedEnquiry.customerPhone && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{selectedEnquiry.customerPhone}</span>
                        </>
                      )}
                      {selectedEnquiry.customerEmail && (
                        <>
                          <span>·</span>
                          <span>{selectedEnquiry.customerEmail}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <select
                      value={selectedEnquiry.workflowStatus}
                      onChange={(e) =>
                        void handleUpdateEnquiryStatus(selectedEnquiry.id, e.target.value as ArchitectProjectStatus)
                      }
                      aria-label="Update enquiry workflow status"
                      className="min-h-[36px] px-3 py-1 glass-input rounded-xl text-xs font-semibold"
                    >
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Requirements Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs glass-surface rounded-2xl p-4">
                  <div>
                    <span className="text-[11px] font-semibold text-[#5C6355] block">
                      Requested Service
                    </span>
                    <span className="font-semibold text-[#31372B]">
                      {selectedEnquiry.serviceTitle || 'General Architectural Consultation'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-[#5C6355] block">
                      Site Location
                    </span>
                    <span className="font-semibold text-[#31372B]">{selectedEnquiry.address || 'Not provided'}</span>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-[#5C6355] block">
                      Supplied Budget
                    </span>
                    <span className="font-mono font-bold text-[#31372B] tabular-nums">
                      {selectedEnquiry.estimatedBudget != null
                        ? formatMoney(selectedEnquiry.estimatedBudget, selectedEnquiry.currency)
                        : 'Not supplied'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-[#5C6355] block">
                      Preferred Consultation / Visit
                    </span>
                    <span className="font-mono font-semibold text-[#31372B]">
                      {selectedEnquiry.preferredConsultationTime || selectedEnquiry.siteVisitDate || 'Flexible'}
                    </span>
                  </div>
                  {selectedEnquiry.plotAreaOrSize && (
                    <div className="sm:col-span-2">
                      <span className="text-[11px] font-semibold text-[#5C6355] block">
                        Plot Area / Project Scale
                      </span>
                      <span className="font-semibold text-[#31372B]">{selectedEnquiry.plotAreaOrSize}</span>
                    </div>
                  )}
                  <div className="sm:col-span-2 pt-2">
                    <span className="text-[11px] font-semibold text-[#5C6355] block mb-1">
                      Client Requirements &amp; Brief
                    </span>
                    <p className="text-[#31372B] whitespace-pre-line leading-relaxed">
                      {selectedEnquiry.notes || 'No additional brief provided.'}
                    </p>
                  </div>
                </div>

                {/* Quick Workflow Actions */}
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => openCreateConsultation(selectedEnquiry)}
                    className="min-h-[38px] px-3.5 py-1.5 glass-btn-secondary rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CalendarClock className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>Schedule Consultation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('proposals')}
                    className="min-h-[38px] px-3.5 py-1.5 findora-btn-coral rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{selectedEnquiry.proposal ? 'Edit / View Proposal' : 'Prepare Proposal'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateDocumentModal(selectedEnquiry.id)}
                    className="min-h-[38px] px-3.5 py-1.5 glass-btn-secondary rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#C93B2B]" />
                    <span>Attach Private File</span>
                  </button>
                </div>

                {/* Follow-Up Question Thread */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#31372B] inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#C93B2B]" />
                      <span>Follow-up Questions &amp; Client Thread ({selectedEnquiry.messages.length})</span>
                    </h3>
                  </div>

                  {/* Follow-up prompt starters */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {[
                      'Could you share your survey plan / plot dimensions?',
                      'What is your target construction budget and timeline?',
                      'Would you prefer a video briefing or an on-site visit?'
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => setMessageDraft(starter)}
                        className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[#31372B] cursor-pointer"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {selectedEnquiry.messages.length === 0 ? (
                      <p className="text-xs text-[#5C6355] py-3">
                        No follow-up messages yet. Ask clarifying questions about plot zoning, deed plans, or design priorities.
                      </p>
                    ) : (
                      selectedEnquiry.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3 rounded-xl text-xs ${
                            m.senderRole === 'customer'
                              ? 'glass-surface mr-6'
                              : 'bg-[#F95C4B]/12 ml-6'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <strong className="text-[#31372B]">{m.senderName}</strong>
                            <span className="text-[#5C6355] font-mono">
                              {new Date(m.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[#31372B] whitespace-pre-line">{m.message}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      type="text"
                      value={messageDraft}
                      onChange={(e) => setMessageDraft(e.target.value)}
                      placeholder="Write a follow-up question or response for this client..."
                      className="flex-1 min-h-[40px] px-3 py-2 glass-input rounded-xl text-xs"
                    />
                    <button
                      type="submit"
                      disabled={isSendingMessage || !messageDraft.trim()}
                      className="min-h-[40px] px-4 py-2 bg-[#31372B] hover:bg-[#1E221A] text-[#FAF7EE] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 5: CONSULTATIONS & STUDIO AVAILABILITY
      ============================================================== */}
      {activeTab === 'consultations' && (
        <div className="space-y-5">
          {/* Consultation Bookings Header & Filter */}
          <div className="findora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setConsultationFilter('all')}
                className={`min-h-[34px] px-3 py-1 rounded-xl font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  consultationFilter === 'all'
                    ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                    : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                }`}
              >
                All ({consultations.length})
              </button>
              {CONSULTATION_STATUSES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setConsultationFilter(s.value)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    consultationFilter === s.value
                      ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                      : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openCreateConsultation(null)}
              className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Book Consultation</span>
            </button>
          </div>

          {filteredConsultations.length === 0 ? (
            sectionErrors.consultations && consultations.length === 0 ? (
              <SectionLoadError
                title="Consultations Unavailable"
                message={sectionErrors.consultations}
                onRetry={() => void loadPortal(true)}
              />
            ) : (
              <div className="findora-glass rounded-3xl p-10 text-center text-xs text-[#5C6355] space-y-2">
                <CalendarClock className="w-8 h-8 mx-auto text-[#C93B2B]/60" />
                <div className="font-editorial font-bold text-base text-[#31372B]">No consultations in this view</div>
                <p>Schedule initial client briefings, design reviews, or site inspections here.</p>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {filteredConsultations.map((c) => (
                <div
                  key={c.id}
                  className="findora-glass rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#31372B]">{c.clientName}</span>
                      <span className="text-[#31372B]/25">·</span>
                      <span className="font-mono font-semibold text-[#C93B2B] tabular-nums">
                        {c.scheduledDate} at {c.scheduledTime} ({c.durationMinutes} mins)
                      </span>
                      <span className="text-[#31372B]/25">·</span>
                      <span className="capitalize font-semibold">{c.consultationMode.replace('_', ' ')}</span>
                      <span className="text-[#31372B]/25">·</span>
                      <span className="capitalize font-bold text-[#31372B]">{c.status}</span>
                    </div>
                    <div className="text-[#5C6355] flex flex-wrap gap-x-3 gap-y-1">
                      {c.locationOrLink && <span>Location / Link: {c.locationOrLink}</span>}
                      {c.clientPhone && <span className="font-mono">{c.clientPhone}</span>}
                      {c.clientEmail && <span>{c.clientEmail}</span>}
                    </div>
                    {c.agenda && <p className="text-[#31372B]">{c.agenda}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {c.status !== 'confirmed' && c.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => void handleQuickConsultationStatus(c, 'confirmed')}
                        className="px-3 py-1.5 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-800 rounded-lg font-semibold cursor-pointer transition-colors"
                      >
                        Confirm
                      </button>
                    )}
                    {c.status !== 'completed' && c.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => void handleQuickConsultationStatus(c, 'completed')}
                        className="px-3 py-1.5 glass-btn-secondary text-[#31372B] rounded-lg font-semibold cursor-pointer"
                      >
                        Complete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditConsultation(c)}
                      className="px-3 py-1.5 glass-btn-secondary rounded-lg font-semibold cursor-pointer"
                    >
                      Reschedule / Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteConsultation(c)}
                      className="px-2.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-700 rounded-lg font-semibold cursor-pointer transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Studio Consultation Availability Settings */}
          <div className="findora-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
              <div>
                <h2 className="font-editorial text-base font-bold text-[#31372B]">Consultation Availability &amp; Fee Settings</h2>
                <p className="text-xs text-[#5C6355]">
                  Configure weekly consultation windows, supported meeting modes, and optional initial briefing fees.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingProfile}
                onClick={() => void handleSaveProfileAndAvailability()}
                className="min-h-[38px] px-4 py-1.5 findora-btn-coral rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingProfile ? 'Saving...' : 'Save Availability'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Initial Consultation Fee ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={profileForm.consultationFee}
                  onChange={(e) => setProfileForm((p) => ({ ...p, consultationFee: e.target.value }))}
                  placeholder="Leave blank if free / quote"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Session Duration (mins)</label>
                <input
                  type="number"
                  min={15}
                  step={15}
                  value={profileForm.consultationDurationMinutes}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, consultationDurationMinutes: e.target.value }))
                  }
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 min-h-[38px] px-3 py-1.5 glass-surface rounded-xl w-full cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.acceptingNewConsultations}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, acceptingNewConsultations: e.target.checked }))
                    }
                    className="accent-[#F95C4B]"
                  />
                  <span className="font-semibold text-[#31372B]">Accepting New Consultations</span>
                </label>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <span className="block font-semibold text-[#31372B]">Supported Consultation Modes</span>
              <div className="flex flex-wrap gap-2">
                {CONSULTATION_MODES.map((m) => {
                  const selected = profileForm.consultationModes.includes(m.value);
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() =>
                        setProfileForm((p) => ({
                          ...p,
                          consultationModes: selected
                            ? p.consultationModes.filter((x) => x !== m.value)
                            : [...p.consultationModes, m.value]
                        }))
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-xl font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <span className="block font-semibold text-[#31372B]">Weekly Consultation Schedule</span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {profileForm.weeklySlots.map((slot, idx) => (
                  <div
                    key={slot.day}
                    className="p-2.5 glass-surface rounded-xl flex items-center justify-between gap-2"
                  >
                    <label className="flex items-center gap-2 font-semibold text-[#31372B] min-w-[100px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            weeklySlots: p.weeklySlots.map((s, i) =>
                              i === idx ? { ...s, enabled: e.target.checked } : s
                            )
                          }))
                        }
                        className="accent-[#F95C4B]"
                      />
                      <span>{slot.day}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        disabled={!slot.enabled}
                        value={slot.startTime}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            weeklySlots: p.weeklySlots.map((s, i) =>
                              i === idx ? { ...s, startTime: e.target.value } : s
                            )
                          }))
                        }
                        className="px-2 py-1 glass-input rounded-lg font-mono disabled:opacity-40"
                      />
                      <span className="text-[#5C6355]">to</span>
                      <input
                        type="time"
                        disabled={!slot.enabled}
                        value={slot.endTime}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            weeklySlots: p.weeklySlots.map((s, i) =>
                              i === idx ? { ...s, endTime: e.target.value } : s
                            )
                          }))
                        }
                        className="px-2 py-1 glass-input rounded-lg font-mono disabled:opacity-40"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 6: PROPOSALS & QUOTATIONS
      ============================================================== */}
      {activeTab === 'proposals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Enquiry Selector */}
          <div className="lg:col-span-4 findora-glass rounded-3xl p-4 space-y-3">
            <h2 className="font-editorial text-sm font-bold text-[#31372B]">Select Client Enquiry</h2>
            {enquiries.length === 0 ? (
              sectionErrors.proposals || sectionErrors.enquiries ? (
                <SectionLoadError
                  compact
                  title="Proposals Unavailable"
                  message={sectionErrors.proposals || sectionErrors.enquiries}
                  onRetry={() => void loadPortal(true)}
                />
              ) : (
                <p className="text-xs text-[#5C6355] py-6 text-center">
                  No client enquiries yet. Proposals are attached to client enquiries.
                </p>
              )
            ) : (
              <div className="space-y-2 max-h-[580px] overflow-y-auto">
                {enquiries.map((enq) => {
                  const active = enq.id === selectedEnquiryId;
                  return (
                    <button
                      key={enq.id}
                      type="button"
                      onClick={() => setSelectedEnquiryId(enq.id)}
                      className={`w-full text-left p-3 rounded-xl cursor-pointer space-y-1 text-xs transition-all ${
                        active
                          ? 'bg-[#F95C4B]/12 shadow-[0_0_0_2px_#F95C4B]'
                          : 'glass-surface hover:bg-[#FAF7EE]/85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#31372B] truncate">{enq.customerName}</span>
                        <span className="text-[10px] font-mono text-[#C93B2B]">
                          {enq.proposal ? enq.proposal.status : 'No proposal'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5C6355] truncate">
                        {enq.projectTitle || enq.serviceTitle || 'Architectural Project'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Proposal Builder */}
          <div className="lg:col-span-8 findora-glass rounded-3xl p-5 space-y-5">
            {!selectedEnquiry ? (
              <div className="py-16 text-center text-xs text-[#5C6355]">
                Select an enquiry on the left to prepare or update an architectural proposal.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                  <div>
                    <div className="text-[11px] font-mono text-[#5C6355]">
                      {selectedEnquiry.proposal
                        ? `${selectedEnquiry.proposal.proposalNumber} · Status: ${selectedEnquiry.proposal.status.toUpperCase()}`
                        : `New Proposal for ${selectedEnquiry.customerName}`}
                    </div>
                    <h2 className="font-editorial text-base font-bold text-[#31372B]">Architectural Proposal &amp; Fee Estimate</h2>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-[#5C6355]">Total Estimated Fee</div>
                    <div className="text-lg font-bold font-mono text-[#C93B2B] tabular-nums">
                      {formatMoney(proposalCalculatedTotal, proposalForm.currency)}
                    </div>
                  </div>
                </div>

                {/* Explicit Distinction Notice: Proposal Estimate vs Accepted Contract */}
                {selectedEnquiry.proposal?.isBindingContract || selectedEnquiry.proposal?.status === 'accepted' ? (
                  <div className="p-3.5 bg-emerald-500/12 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5">
                    <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Accepted Scope &amp; Client Agreement</div>
                      <p className="text-[11px] text-emerald-900 mt-0.5">
                        This proposal was formally accepted by {selectedEnquiry.customerName}
                        {selectedEnquiry.proposal.contractAcceptedAt
                          ? ` on ${new Date(selectedEnquiry.proposal.contractAcceptedAt).toLocaleString()}`
                          : ''}. Submitting a new revision below creates a fresh addendum proposal for client approval.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 bg-amber-500/12 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Non-Binding Fee Estimate &amp; Scope Proposal</div>
                      <p className="text-[11px] text-amber-900 mt-0.5">
                        A proposal or estimate is <strong>not a binding contract</strong> until the client explicitly reviews and accepts it inside their customer account. Draft proposals remain invisible to the client until sent.
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-[#31372B] mb-1">Proposal Title</label>
                      <input
                        type="text"
                        value={proposalForm.title}
                        onChange={(e) => setProposalForm((p) => ({ ...p, title: e.target.value }))}
                        className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Currency</label>
                      <select
                        value={proposalForm.currency}
                        onChange={(e) => setProposalForm((p) => ({ ...p, currency: e.target.value }))}
                        className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                      >
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Scope of Work</label>
                    <textarea
                      rows={3}
                      value={proposalForm.scopeOfWork}
                      onChange={(e) => setProposalForm((p) => ({ ...p, scopeOfWork: e.target.value }))}
                      placeholder="Describe architectural stages covered, design approach, site coordination, and assumptions..."
                      className="w-full px-3 py-2 glass-input rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">
                      Deliverables List (one deliverable per line)
                    </label>
                    <textarea
                      rows={4}
                      value={proposalForm.deliverablesText}
                      onChange={(e) => setProposalForm((p) => ({ ...p, deliverablesText: e.target.value }))}
                      className="w-full px-3 py-2 glass-input rounded-xl font-mono text-[11px]"
                    />
                  </div>

                  {/* Fee Breakdown Rows */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-[#31372B]">Phased Fee Breakdown</label>
                      <button
                        type="button"
                        onClick={() =>
                          setProposalForm((p) => ({
                            ...p,
                            feeBreakdown: [...p.feeBreakdown, makeFeeRow('Additional Stage', '', 0)]
                          }))
                        }
                        className="px-2.5 py-1 glass-btn-secondary rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#C93B2B]" />
                        <span>Add Fee Stage</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {proposalForm.feeBreakdown.map((row, idx) => (
                        <div
                          key={row.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 glass-surface rounded-xl items-center"
                        >
                          <input
                            type="text"
                            placeholder="Stage / Phase"
                            value={row.phase}
                            onChange={(e) =>
                              setProposalForm((p) => ({
                                ...p,
                                feeBreakdown: p.feeBreakdown.map((r, i) =>
                                  i === idx ? { ...r, phase: e.target.value } : r
                                )
                              }))
                            }
                            className="sm:col-span-4 px-2.5 py-1.5 glass-input rounded-lg"
                          />
                          <input
                            type="text"
                            placeholder="Fee description"
                            value={row.description}
                            onChange={(e) =>
                              setProposalForm((p) => ({
                                ...p,
                                feeBreakdown: p.feeBreakdown.map((r, i) =>
                                  i === idx ? { ...r, description: e.target.value } : r
                                )
                              }))
                            }
                            className="sm:col-span-5 px-2.5 py-1.5 glass-input rounded-lg"
                          />
                          <input
                            type="number"
                            min={0}
                            placeholder="Amount"
                            value={row.amount}
                            onChange={(e) =>
                              setProposalForm((p) => ({
                                ...p,
                                feeBreakdown: p.feeBreakdown.map((r, i) =>
                                  i === idx ? { ...r, amount: Number(e.target.value) || 0 } : r
                                )
                              }))
                            }
                            className="sm:col-span-2 px-2.5 py-1.5 glass-input rounded-lg font-mono text-right"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setProposalForm((p) => ({
                                ...p,
                                feeBreakdown: p.feeBreakdown.filter((_, i) => i !== idx)
                              }))
                            }
                            className="sm:col-span-1 text-[#5C6355] hover:text-red-600 p-1.5 justify-self-end cursor-pointer"
                            aria-label="Remove fee row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Estimated Timeline</label>
                      <input
                        type="text"
                        value={proposalForm.estimatedTimeline}
                        onChange={(e) => setProposalForm((p) => ({ ...p, estimatedTimeline: e.target.value }))}
                        placeholder="e.g. 6 - 8 weeks"
                        className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">Estimate Valid Until</label>
                      <input
                        type="date"
                        value={proposalForm.validUntil}
                        onChange={(e) => setProposalForm((p) => ({ ...p, validUntil: e.target.value }))}
                        className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#31372B] mb-1">
                        Fee Estimate Override (Optional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={proposalForm.overrideEstimate}
                        onChange={(e) => setProposalForm((p) => ({ ...p, overrideEstimate: e.target.value }))}
                        placeholder="Auto-summed from stages"
                        className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#31372B] mb-1">Terms, Exclusions &amp; Conditions</label>
                    <textarea
                      rows={3}
                      value={proposalForm.termsAndConditions}
                      onChange={(e) => setProposalForm((p) => ({ ...p, termsAndConditions: e.target.value }))}
                      className="w-full px-3 py-2 glass-input rounded-xl"
                    />
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={isSavingProposal}
                      onClick={() => void handleSaveOrSendProposal('save_draft')}
                      className="min-h-[40px] px-4 py-2 glass-btn-secondary text-[#31372B] rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Private Draft</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingProposal}
                      onClick={() => void handleSaveOrSendProposal('send_to_client')}
                      className="min-h-[40px] px-5 py-2 findora-btn-coral rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSavingProposal ? 'Sending...' : 'Send Proposal to Client'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 7: PROJECTS & MILESTONES
      ============================================================== */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'active' as const, label: 'Active Projects' },
                { id: 'awaiting' as const, label: 'Pending Proposal Acceptance' },
                { id: 'completed' as const, label: 'Completed' },
                { id: 'all' as const, label: 'All Projects' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setProjectFilter(f.id)}
                  className={`min-h-[34px] px-3.5 py-1 rounded-xl font-semibold cursor-pointer transition-colors ${
                    projectFilter === f.id
                      ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                      : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 findora-glass rounded-3xl p-4 space-y-2">
              {filteredProjects.length === 0 ? (
                sectionErrors.projects || sectionErrors.enquiries ? (
                  <SectionLoadError
                    compact
                    title="Projects Unavailable"
                    message={sectionErrors.projects || sectionErrors.enquiries}
                    onRetry={() => void loadPortal(true)}
                  />
                ) : (
                  <p className="text-xs text-[#5C6355] py-6 text-center">No projects match this filter.</p>
                )
              ) : (
                filteredProjects.map((proj) => {
                  const active = proj.id === selectedProjectId;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className={`w-full text-left p-3.5 rounded-2xl cursor-pointer space-y-1 text-xs transition-all ${
                        active
                          ? 'bg-[#F95C4B]/12 shadow-[0_0_0_2px_#F95C4B]'
                          : 'glass-surface hover:bg-[#FAF7EE]/85'
                      }`}
                    >
                      <div className="font-bold text-[#31372B] truncate">
                        {proj.projectTitle || proj.serviceTitle || proj.customerName}
                      </div>
                      <div className="text-[11px] text-[#5C6355] flex items-center justify-between">
                        <span>{proj.customerName}</span>
                        <span className="font-mono tabular-nums text-[#C93B2B] font-semibold">
                          {proj.milestones.filter((m) => m.status === 'completed').length}/{proj.milestones.length} done
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="lg:col-span-8 findora-glass rounded-3xl p-5 sm:p-6 space-y-5">
              {!selectedProject ? (
                <p className="text-xs text-[#5C6355] py-12 text-center">
                  Select a project to track architectural milestones and stage progress.
                </p>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
                    <div>
                      <h2 className="text-lg font-editorial font-bold text-[#31372B]">
                        {selectedProject.projectTitle || selectedProject.serviceTitle || 'Architectural Project'}
                      </h2>
                      <div className="text-xs text-[#5C6355]">
                        Client: <strong className="text-[#31372B]">{selectedProject.customerName}</strong> · Status:{' '}
                        <strong className="text-[#C93B2B]">
                          {STATUS_LABEL_MAP[selectedProject.workflowStatus] || selectedProject.workflowStatus}
                        </strong>
                      </div>
                    </div>

                    <select
                      value={selectedProject.workflowStatus}
                      onChange={(e) =>
                        void handleUpdateEnquiryStatus(selectedProject.id, e.target.value as ArchitectProjectStatus)
                      }
                      aria-label="Update project status"
                      className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl text-xs font-semibold text-[#31372B]"
                    >
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Milestone List */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-[#31372B]">
                      Project Milestones ({selectedProject.milestones.length})
                    </h3>
                    {selectedProject.milestones.length === 0 ? (
                      <p className="text-xs text-[#5C6355] py-4">
                        No milestones added yet. Add stage milestones such as Concept Design, Municipal Permit Pack, or Technical Drawings.
                      </p>
                    ) : (
                      selectedProject.milestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="p-3.5 glass-surface rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-bold text-[#31372B]">{ms.title}</div>
                            <div className="text-[11px] text-[#5C6355] flex flex-wrap gap-x-2">
                              {ms.stageName && <span>{ms.stageName}</span>}
                              {ms.dueDate && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono tabular-nums">Due {ms.dueDate.slice(0, 10)}</span>
                                </>
                              )}
                            </div>
                            {ms.description && <p className="text-[11px] text-[#5C6355]">{ms.description}</p>}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              value={ms.status}
                              onChange={(e) =>
                                void handleMilestoneStatusChange(
                                  selectedProject.id,
                                  ms,
                                  e.target.value as ArchitectMilestoneStatus
                                )
                              }
                              aria-label={`Status for ${ms.title}`}
                              className="min-h-[34px] px-2.5 py-1 glass-input rounded-lg text-[11px] font-semibold text-[#31372B]"
                            >
                              {MILESTONE_STATUSES.map((st) => (
                                <option key={st.value} value={st.value}>
                                  {st.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeleteMilestone(selectedProject.id, ms)}
                              className="p-1.5 bg-red-500/10 text-red-700 hover:bg-red-500/20 rounded-lg cursor-pointer transition-colors"
                              aria-label={`Delete milestone ${ms.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add Milestone Form */}
                  <form
                    onSubmit={handleSaveMilestone}
                    className="p-4 glass-surface rounded-2xl space-y-3 text-xs"
                  >
                    <div className="font-bold text-[#31372B]">Add Project Milestone</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={milestoneForm.title}
                        onChange={(e) => setMilestoneForm((m) => ({ ...m, title: e.target.value }))}
                        placeholder="Milestone title (e.g. Concept Floor Plans v1)"
                        className="sm:col-span-2 min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                      />
                      <input
                        type="date"
                        value={milestoneForm.dueDate}
                        onChange={(e) => setMilestoneForm((m) => ({ ...m, dueDate: e.target.value }))}
                        className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={milestoneForm.stageName}
                        onChange={(e) => setMilestoneForm((m) => ({ ...m, stageName: e.target.value }))}
                        className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                      >
                        {ARCHITECT_STAGE_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <select
                        value={milestoneForm.status}
                        onChange={(e) =>
                          setMilestoneForm((m) => ({ ...m, status: e.target.value as ArchitectMilestoneStatus }))
                        }
                        className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                      >
                        {MILESTONE_STATUSES.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={milestoneForm.description}
                      onChange={(e) => setMilestoneForm((m) => ({ ...m, description: e.target.value }))}
                      placeholder="Milestone notes or review deliverable details (optional)"
                      className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isSavingMilestone}
                        className="min-h-[38px] px-4 py-1.5 findora-btn-coral rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isSavingMilestone ? 'Adding...' : 'Add Milestone'}</span>
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 8: PRIVATE PROJECT DOCUMENTS
      ============================================================== */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="findora-glass rounded-3xl p-5 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-editorial font-bold text-[#31372B] flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#C93B2B]" />
                  <span>Private Project Documents &amp; Client Deliverables</span>
                </h2>
                <p className="text-xs text-[#5C6355]">
                  Files uploaded here (PDF plans, drawings, permit packs, specifications, contracts) are restricted strictly to your studio and the assigned client — never exposed on public endpoints.
                </p>
              </div>
              <button
                type="button"
                disabled={enquiries.length === 0}
                onClick={() => openCreateDocumentModal()}
                className="min-h-[40px] px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Upload Private Document</span>
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#5C6355] font-semibold">Project Filter:</span>
              <select
                value={docProjectFilter}
                onChange={(e) => setDocProjectFilter(e.target.value)}
                aria-label="Filter documents by project"
                className="min-h-[36px] px-3 py-1 glass-input rounded-xl text-xs text-[#31372B]"
              >
                <option value="all">All Projects ({documents.length})</option>
                {enquiries.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.customerName} — {e.projectTitle || e.serviceTitle || e.id.slice(0, 6)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredDocuments.length === 0 ? (
            sectionErrors.documents && documents.length === 0 ? (
              <SectionLoadError
                title="Documents Unavailable"
                message={sectionErrors.documents}
                onRetry={() => void loadPortal(true)}
              />
            ) : (
              <div className="findora-glass rounded-3xl p-10 text-center space-y-2 text-xs text-[#5C6355]">
                <FileText className="w-8 h-8 mx-auto text-[#C93B2B]/60" />
                <div className="font-editorial font-bold text-base text-[#31372B]">No private project documents uploaded yet</div>
                <p className="max-w-md mx-auto">
                  Attach CAD exports as PDF, floor plans, specifications, or permit drawing sets directly to an active client enquiry or project.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {filteredDocuments.map((doc) => {
                const parentEnq = enquiriesById.get(doc.bookingId);
                return (
                  <div
                    key={doc.id}
                    className="findora-glass glass-card-hover rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-sm text-[#31372B] truncate">{doc.title}</div>
                        <div className="text-[11px] text-[#5C6355] flex flex-wrap gap-x-1.5">
                          <span className="capitalize">{doc.documentType.replace(/_/g, ' ')}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{doc.versionLabel || 'v1.0'}</span>
                          {parentEnq && (
                            <>
                              <span>·</span>
                              <span>Client: {parentEnq.customerName}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className={doc.isSharedWithClient ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {doc.isSharedWithClient ? 'Shared with Client' : 'Studio Internal Only'}
                          </span>
                        </div>
                        {doc.notes && <p className="text-[11px] text-[#5C6355]">{doc.notes}</p>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href={doc.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 glass-btn-secondary rounded-xl font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#C93B2B]" />
                        <span>View File</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleToggleShareDoc(doc)}
                        className="px-3 py-1.5 glass-btn-secondary rounded-xl font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {doc.isSharedWithClient ? 'Restrict to Studio' : 'Share with Client'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc)}
                        className="px-2.5 py-1.5 bg-red-500/10 text-red-700 hover:bg-red-500/20 rounded-xl font-semibold cursor-pointer transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          TAB 9: STUDIO PROFILE
      ============================================================== */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfileAndAvailability} className="space-y-5 text-xs">
          <div className="findora-glass rounded-3xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
              <div>
                <h2 className="text-lg font-editorial font-bold text-[#31372B]">Architecture Practice Profile</h2>
                <p className="text-[#5C6355]">
                  Keep studio contact info, architectural specialties, stages, and pin location accurate for client discovery.
                </p>
              </div>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="min-h-[40px] px-5 py-2 findora-btn-coral rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingProfile ? 'Saving...' : 'Save Studio Profile'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Studio / Practice Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.businessName}
                  onChange={(e) => setProfileForm((p) => ({ ...p, businessName: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Principal Architect / Contact Person</label>
                <input
                  type="text"
                  value={profileForm.contactPerson}
                  onChange={(e) => setProfileForm((p) => ({ ...p, contactPerson: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Studio Email</label>
                <input
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">City</label>
                <input
                  type="text"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Service Areas Covered</label>
                <input
                  type="text"
                  value={profileForm.serviceAreas}
                  onChange={(e) => setProfileForm((p) => ({ ...p, serviceAreas: e.target.value }))}
                  placeholder="e.g. Colombo, Kandy, Galle, Island-wide consultations"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Provider-Submitted Registration / Charter ID
                </label>
                <input
                  type="text"
                  value={profileForm.professionalRegistrationNo}
                  onChange={(e) => setProfileForm((p) => ({ ...p, professionalRegistrationNo: e.target.value }))}
                  placeholder="Optional registration number (shown as unverified unless audited)"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                />
                <p className="text-[11px] text-[#5C6355] mt-1">
                  Self-reported identifier only; Findora does not claim independent statutory charter verification.
                </p>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Native Currency &amp; Radius (km)</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={profileForm.nativeCurrency}
                    onChange={(e) => setProfileForm((p) => ({ ...p, nativeCurrency: e.target.value }))}
                    className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={profileForm.serviceRadiusKm}
                    onChange={(e) => setProfileForm((p) => ({ ...p, serviceRadiusKm: e.target.value }))}
                    className="min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">WhatsApp Number (Optional)</label>
                <input
                  type="text"
                  value={profileForm.whatsappNumber}
                  onChange={(e) => setProfileForm((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  placeholder="+94 77 ..."
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Studio Working Hours</label>
                <input
                  type="text"
                  value={profileForm.workingHours}
                  onChange={(e) => setProfileForm((p) => ({ ...p, workingHours: e.target.value }))}
                  placeholder="09:00 - 17:30 (Mon - Fri)"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Preferred Client Contact</label>
                <select
                  value={profileForm.contactPreference}
                  onChange={(e) =>
                    setProfileForm((p) => ({
                      ...p,
                      contactPreference: e.target.value as ArchitectTradeProfile['contactPreference']
                    }))
                  }
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                >
                  <option value="phone_and_app">Phone &amp; Findora Messages</option>
                  <option value="app_only">Findora Messages Only</option>
                  <option value="whatsapp">WhatsApp &amp; Phone</option>
                  <option value="phone_only">Phone Only</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Studio Team Size</label>
                <input
                  type="number"
                  min={1}
                  value={profileForm.teamSize}
                  onChange={(e) => setProfileForm((p) => ({ ...p, teamSize: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Practice Description &amp; Design Ethos</label>
              <textarea
                rows={3}
                value={profileForm.description}
                onChange={(e) => setProfileForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">
                Credentials / Academic &amp; Studio Affiliations Note (Self-Reported)
              </label>
              <input
                type="text"
                value={profileForm.studioCredentialsNote}
                onChange={(e) => setProfileForm((p) => ({ ...p, studioCredentialsNote: e.target.value }))}
                placeholder="e.g. M.Sc Architecture, Member of SLIA / RIBA (shown as studio-supplied details)"
                className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">
                Permit &amp; Council Drawing Assistance Scope
              </label>
              <textarea
                rows={2}
                value={profileForm.permitAssistanceScope}
                onChange={(e) => setProfileForm((p) => ({ ...p, permitAssistanceScope: e.target.value }))}
                placeholder="Describe municipal drawing packages, CoC/UDA submission prep, etc. (Note: Findora displays a non-guarantee disclaimer.)"
                className="w-full px-3 py-2 glass-input rounded-xl"
              />
            </div>

            {/* Architectural Practice Stages */}
            <div className="space-y-2">
              <label className="block font-semibold text-[#31372B]">Architectural Delivery Stages Offered</label>
              <div className="flex flex-wrap gap-2">
                {ARCHITECT_STAGE_OPTIONS.map((stage) => {
                  const selected = profileForm.architecturalStages.includes(stage);
                  return (
                    <button
                      key={stage}
                      type="button"
                      onClick={() =>
                        setProfileForm((p) => ({
                          ...p,
                          architecturalStages: selected
                            ? p.architecturalStages.filter((x) => x !== stage)
                            : [...p.architecturalStages, stage]
                        }))
                      }
                      className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {stage}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Design Specialties */}
            <div className="space-y-2">
              <label className="block font-semibold text-[#31372B]">Architectural &amp; Design Specialties</label>
              <div className="flex flex-wrap gap-2">
                {ARCHITECT_DESIGN_SPECIALTIES.map((sp) => {
                  const selected = profileForm.designSpecialties.includes(sp);
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() =>
                        setProfileForm((p) => ({
                          ...p,
                          designSpecialties: selected
                            ? p.designSpecialties.filter((x) => x !== sp)
                            : [...p.designSpecialties, sp]
                        }))
                      }
                      className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
                          : 'bg-[#FAF7EE]/60 text-[#31372B] hover:bg-[#E8DEC8]/45'
                      }`}
                    >
                      {sp}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 max-w-md pt-1">
                <input
                  type="text"
                  value={customSpecialtyInput}
                  onChange={(e) => setCustomSpecialtyInput(e.target.value)}
                  placeholder="Add custom specialty..."
                  className="flex-1 min-h-[36px] px-3 py-1 glass-input rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = customSpecialtyInput.trim();
                    if (!v) return;
                    if (!profileForm.designSpecialties.includes(v)) {
                      setProfileForm((p) => ({ ...p, designSpecialties: [...p.designSpecialties, v] }));
                    }
                    setCustomSpecialtyInput('');
                  }}
                  className="px-3.5 py-1 glass-btn-secondary rounded-xl font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Studio Location Map Picker */}
            <div className="space-y-2 pt-3">
              <label className="block font-semibold text-[#31372B]">Studio Location Pin</label>
              <GoogleMapPinPicker
                initialLat={profileForm.latitude ?? undefined}
                initialLng={profileForm.longitude ?? undefined}
                initialAddress={profileForm.formattedAddress || profileForm.address || profileForm.city}
                initialHasSelection={profileForm.latitude != null && profileForm.longitude != null}
                title="Pin Studio Location"
                description="Search or drag pin to confirm your practice address for nearby client distance calculation."
                confirmButtonText="Apply Studio Pin"
                onConfirm={(coords) => {
                  setProfileForm((p) => ({
                    ...p,
                    latitude: coords.latitude ?? coords.lat,
                    longitude: coords.longitude ?? coords.lng,
                    formattedAddress: coords.formattedAddress || p.formattedAddress,
                    address: coords.formattedAddress || p.address,
                    city: coords.city || p.city,
                    placeId: coords.placeId || p.placeId
                  }));
                  toast.success('Pin updated. Click "Save Studio Profile" to persist.', { title: 'Pin Applied' });
                }}
                onCancel={() => {}}
              />
            </div>
          </div>
        </form>
      )}
        </>
      )}

      {/* ==============================================================
          MODAL: CREATE / EDIT ARCHITECTURAL SERVICE
      ============================================================== */}
      {isServiceModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Architectural Service Modal"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-lg font-editorial font-bold text-[#31372B]">
                {editingService ? 'Edit Architectural Service' : 'New Architectural Service'}
              </h2>
              <button
                type="button"
                onClick={() => void closeServiceModalWithCleanup()}
                className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-4">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Offering Title *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.title}
                  onChange={(e) => setServiceForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Custom Two-Storey Residential Concept & Floor Plans"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Category</label>
                  <select
                    value={serviceForm.subcategory}
                    onChange={(e) => setServiceForm((f) => ({ ...f, subcategory: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    {ARCHITECT_SUBCATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Pricing Model</label>
                  <select
                    value={serviceForm.pricingType}
                    onChange={(e) =>
                      setServiceForm((f) => ({ ...f, pricingType: e.target.value as ServicePriceType }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    <option value="quote">Proposal / Estimate Required</option>
                    <option value="fixed">Fixed Package Fee</option>
                    <option value="hourly">Hourly Consultation Rate</option>
                    <option value="range">Fee Range</option>
                  </select>
                </div>
              </div>

              {serviceForm.subcategory === 'permit_assistance' && (
                <div className="p-3 bg-amber-500/12 rounded-xl text-[11px] text-amber-900">
                  Note: Permit preparation and submission support does not guarantee municipal council approval or regulatory clearance.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Base Fee ({serviceForm.currency})</label>
                  <input
                    type="number"
                    min={0}
                    value={serviceForm.basePrice}
                    onChange={(e) => setServiceForm((f) => ({ ...f, basePrice: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Unit</label>
                  <input
                    type="text"
                    value={serviceForm.unit}
                    onChange={(e) => setServiceForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="per project / sq.ft / session"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Revision Rounds</label>
                  <input
                    type="number"
                    min={0}
                    value={serviceForm.revisionRounds}
                    onChange={(e) => setServiceForm((f) => ({ ...f, revisionRounds: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Primary Stage</label>
                  <select
                    value={serviceForm.architecturalStage}
                    onChange={(e) => setServiceForm((f) => ({ ...f, architecturalStage: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    {ARCHITECT_STAGE_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Estimated Turnaround</label>
                  <input
                    type="text"
                    value={serviceForm.estimatedDurationText}
                    onChange={(e) => setServiceForm((f) => ({ ...f, estimatedDurationText: e.target.value }))}
                    placeholder="e.g. 2 - 4 weeks"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Service Area</label>
                  <input
                    type="text"
                    value={serviceForm.serviceArea}
                    onChange={(e) => setServiceForm((f) => ({ ...f, serviceArea: e.target.value }))}
                    placeholder="e.g. Western Province"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Service Scope &amp; Deliverables</label>
                <textarea
                  rows={3}
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe deliverables, CAD/3D drawings included, site meetings, and exclusions..."
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Deliverables Summary (Shown to Clients)
                </label>
                <input
                  type="text"
                  value={serviceForm.deliverablesSummary}
                  onChange={(e) => setServiceForm((f) => ({ ...f, deliverablesSummary: e.target.value }))}
                  placeholder="e.g. Schematic Floor Plans, 2 Elevation Views, 3D Concept Walkthrough"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>

              <ServiceImageUpload
                uploadType="architect_service"
                providerId={provider?.id || ''}
                label="Cover Image / Design Sample (Optional)"
                value={
                  serviceForm.imageUrl
                    ? {
                        url: serviceForm.imageUrl,
                        fileId: serviceForm.imagekitFileId || undefined,
                        filePath: serviceForm.imagekitFilePath || undefined
                      }
                    : null
                }
                onUploadComplete={(asset) => {
                  if (asset.fileId) {
                    setSessionServiceUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                  setServiceForm((f) => ({
                    ...f,
                    imageUrl: asset.url,
                    imagekitFileId: asset.fileId || '',
                    imagekitFilePath: asset.filePath || ''
                  }));
                }}
                onRemove={() => {
                  setServiceForm((f) => ({
                    ...f,
                    imageUrl: '',
                    imagekitFileId: '',
                    imagekitFilePath: ''
                  }));
                }}
              />

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closeServiceModalWithCleanup()}
                  className="min-h-[38px] px-4 py-1.5 glass-btn-secondary rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingService}
                  className="min-h-[38px] px-5 py-1.5 findora-btn-coral rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSavingService ? 'Saving...' : editingService ? 'Save Changes' : 'Publish Offering'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL: CREATE / EDIT PORTFOLIO ITEM
      ============================================================== */}
      {isPortfolioModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Architectural Portfolio Modal"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-lg font-editorial font-bold text-[#31372B]">
                {editingPortfolioItem ? 'Edit Portfolio Work' : 'Upload Architectural Portfolio Item'}
              </h2>
              <button
                type="button"
                onClick={() => void closePortfolioModalWithCleanup()}
                className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePortfolio} className="space-y-4">
              <ServiceImageUpload
                uploadType="architect_portfolio"
                providerId={provider?.id || ''}
                label="Architectural Photo, Drawing, Floor Plan or Render *"
                helperText="JPEG, PNG, WebP, GIF, AVIF, or SVG up to 10 MB."
                value={
                  portfolioForm.imageUrl
                    ? {
                        url: portfolioForm.imageUrl,
                        fileId: portfolioForm.imagekitFileId || undefined,
                        filePath: portfolioForm.imagekitFilePath || undefined
                      }
                    : null
                }
                onUploadComplete={(asset) => {
                  if (asset.fileId) {
                    setSessionPortfolioUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                  setPortfolioForm((f) => ({
                    ...f,
                    imageUrl: asset.url,
                    imagekitFileId: asset.fileId || '',
                    imagekitFilePath: asset.filePath || ''
                  }));
                }}
                onRemove={() =>
                  setPortfolioForm((f) => ({
                    ...f,
                    imageUrl: '',
                    imagekitFileId: '',
                    imagekitFilePath: ''
                  }))
                }
              />

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Project Title *</label>
                <input
                  type="text"
                  required
                  value={portfolioForm.title}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Courtyard Residence — Nawala"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Media / Drawing Type</label>
                  <select
                    value={portfolioForm.itemType}
                    onChange={(e) =>
                      setPortfolioForm((f) => ({ ...f, itemType: e.target.value as ArchitectPortfolioItemType }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    {PORTFOLIO_ITEM_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Project Typology</label>
                  <select
                    value={portfolioForm.projectCategory}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, projectCategory: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    {PORTFOLIO_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Location</label>
                  <input
                    type="text"
                    value={portfolioForm.locationLabel}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, locationLabel: e.target.value }))}
                    placeholder="e.g. Colombo 05"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Floor Area (sq.m)</label>
                  <input
                    type="number"
                    min={1}
                    value={portfolioForm.areaSqm}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, areaSqm: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Year</label>
                  <input
                    type="text"
                    value={portfolioForm.completionYear}
                    onChange={(e) => setPortfolioForm((f) => ({ ...f, completionYear: e.target.value }))}
                    placeholder="e.g. 2025"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Associate with Service Offering (Optional)
                </label>
                <select
                  value={portfolioForm.serviceListingId}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, serviceListingId: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                >
                  <option value="">General Studio Portfolio (shown across all studio listings)</option>
                  {services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Project Description &amp; Concept Brief</label>
                <textarea
                  rows={3}
                  value={portfolioForm.description}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">
                  Architectural &amp; Material Notes (Optional)
                </label>
                <input
                  type="text"
                  value={portfolioForm.designNotes}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, designNotes: e.target.value }))}
                  placeholder="e.g. Passive cross-ventilation courtyard, fair-faced concrete & reclaimed teak"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={portfolioForm.isPublished}
                  onChange={(e) => setPortfolioForm((f) => ({ ...f, isPublished: e.target.checked }))}
                  className="mt-0.5 accent-[#F95C4B]"
                />
                <div>
                  <div className="font-bold text-[#31372B]">Publish publicly on Findora marketplace</div>
                  <p className="text-[11px] text-[#5C6355]">
                    Unchecked items remain Private Drafts visible only inside your Studio Console.
                  </p>
                </div>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closePortfolioModalWithCleanup()}
                  className="min-h-[38px] px-4 py-1.5 glass-btn-secondary rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPortfolio}
                  className="min-h-[38px] px-5 py-1.5 findora-btn-coral rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSavingPortfolio ? 'Saving...' : 'Save Portfolio Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL: CREATE / EDIT CONSULTATION BOOKING
      ============================================================== */}
      {isConsultationModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Schedule Consultation Modal"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-xl w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-lg font-editorial font-bold text-[#31372B]">
                {editingConsultation ? 'Update Consultation Booking' : 'Schedule Architectural Consultation'}
              </h2>
              <button
                type="button"
                onClick={() => setIsConsultationModalOpen(false)}
                className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveConsultation} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Link to Client Enquiry (Optional)</label>
                <select
                  value={consultationForm.bookingId}
                  onChange={(e) => {
                    const bid = e.target.value;
                    const linked = enquiriesById.get(bid);
                    setConsultationForm((f) => ({
                      ...f,
                      bookingId: bid,
                      ...(linked
                        ? {
                            clientName: linked.customerName || f.clientName,
                            clientPhone: linked.customerPhone || f.clientPhone,
                            clientEmail: linked.customerEmail || f.clientEmail,
                            serviceListingId: linked.serviceId || f.serviceListingId
                          }
                        : {})
                    }));
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                >
                  <option value="">Standalone consultation (no enquiry linked)</option>
                  {enquiries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.customerName} — {e.projectTitle || e.serviceTitle || e.id.slice(0, 6)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Client Name *</label>
                  <input
                    type="text"
                    required
                    value={consultationForm.clientName}
                    onChange={(e) => setConsultationForm((f) => ({ ...f, clientName: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Consultation Mode</label>
                  <select
                    value={consultationForm.consultationMode}
                    onChange={(e) =>
                      setConsultationForm((f) => ({
                        ...f,
                        consultationMode: e.target.value as ArchitectConsultationMode
                      }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    {CONSULTATION_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={consultationForm.scheduledDate}
                    onChange={(e) => setConsultationForm((f) => ({ ...f, scheduledDate: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Time *</label>
                  <input
                    type="time"
                    required
                    value={consultationForm.scheduledTime}
                    onChange={(e) => setConsultationForm((f) => ({ ...f, scheduledTime: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Duration (mins)</label>
                  <input
                    type="number"
                    min={15}
                    step={15}
                    value={consultationForm.durationMinutes}
                    onChange={(e) => setConsultationForm((f) => ({ ...f, durationMinutes: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Meeting Link or Address</label>
                <input
                  type="text"
                  value={consultationForm.locationOrLink}
                  onChange={(e) => setConsultationForm((f) => ({ ...f, locationOrLink: e.target.value }))}
                  placeholder="Studio address, site coordinates, or video meeting URL"
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Agenda / Briefing Topics</label>
                <textarea
                  rows={2}
                  value={consultationForm.agenda}
                  onChange={(e) => setConsultationForm((f) => ({ ...f, agenda: e.target.value }))}
                  className="w-full px-3 py-2 glass-input rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Booking Status</label>
                <select
                  value={consultationForm.status}
                  onChange={(e) =>
                    setConsultationForm((f) => ({
                      ...f,
                      status: e.target.value as ArchitectConsultationStatus
                    }))
                  }
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                >
                  {CONSULTATION_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsConsultationModalOpen(false)}
                  className="min-h-[38px] px-4 py-1.5 glass-btn-secondary rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingConsultation}
                  className="min-h-[38px] px-5 py-1.5 findora-btn-coral rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSavingConsultation ? 'Saving...' : 'Save Consultation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL: UPLOAD PRIVATE PROJECT DOCUMENT
      ============================================================== */}
      {isDocModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Private Document Upload Modal"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-xl w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-lg font-editorial font-bold text-[#31372B]">Attach Private Project Document</h2>
              <button
                type="button"
                onClick={() => void closeDocModalWithCleanup()}
                className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDocument} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-[#31372B] mb-1">Assigned Client Project *</label>
                <select
                  required
                  value={docForm.bookingId}
                  onChange={(e) => setDocForm((f) => ({ ...f, bookingId: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                >
                  <option value="">Select client project...</option>
                  {enquiries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.customerName} — {e.projectTitle || e.serviceTitle || e.id.slice(0, 6)}
                    </option>
                  ))}
                </select>
              </div>

              <ServiceImageUpload
                uploadType="architect_document"
                providerId={provider?.id || ''}
                label="Upload Project File (PDF, Drawing, Floor Plan, Site Photo) *"
                helperText="PDF, JPEG, PNG, WebP, AVIF, or SVG up to 15 MB."
                value={
                  docForm.fileUrl
                    ? {
                        url: docForm.fileUrl,
                        fileId: docForm.imagekitFileId || undefined,
                        filePath: docForm.imagekitFilePath || undefined,
                        fileName: docForm.fileName || undefined,
                        mimeType: docForm.mimeType || undefined,
                        fileSize: docForm.fileSize || undefined
                      }
                    : null
                }
                onUploadComplete={(asset) => {
                  if (asset.fileId) {
                    setSessionDocUploadedIds((prev) => [...prev, asset.fileId!]);
                  }
                  setDocForm((f) => ({
                    ...f,
                    fileUrl: asset.url,
                    imagekitFileId: asset.fileId || '',
                    imagekitFilePath: asset.filePath || '',
                    fileName: asset.fileName || f.fileName,
                    mimeType: asset.mimeType || f.mimeType,
                    fileSize: asset.fileSize || f.fileSize,
                    title: f.title || (asset.fileName ? asset.fileName.replace(/\.[^/.]+$/, '') : '')
                  }));
                }}
                onRemove={() =>
                  setDocForm((f) => ({
                    ...f,
                    fileUrl: '',
                    imagekitFileId: '',
                    imagekitFilePath: '',
                    fileName: '',
                    mimeType: '',
                    fileSize: 0
                  }))
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Document Title *</label>
                  <input
                    type="text"
                    required
                    value={docForm.title}
                    onChange={(e) => setDocForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Ground Floor Schematic Plan"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Document Classification</label>
                  <select
                    value={docForm.documentType}
                    onChange={(e) =>
                      setDocForm((f) => ({ ...f, documentType: e.target.value as ArchitectDocumentType }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  >
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#31372B] mb-1">Revision / Version</label>
                  <input
                    type="text"
                    value={docForm.versionLabel}
                    onChange={(e) => setDocForm((f) => ({ ...f, versionLabel: e.target.value }))}
                    placeholder="v1.0 / Rev A"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#31372B] mb-1">Revision Notes</label>
                  <input
                    type="text"
                    value={docForm.notes}
                    onChange={(e) => setDocForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Optional notes for the client or internal records"
                    className="w-full min-h-[38px] px-3 py-1.5 glass-input rounded-xl"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 glass-surface rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={docForm.isSharedWithClient}
                  onChange={(e) => setDocForm((f) => ({ ...f, isSharedWithClient: e.target.checked }))}
                  className="mt-0.5 accent-[#F95C4B]"
                />
                <div>
                  <div className="font-bold text-[#31372B]">Share with assigned client</div>
                  <p className="text-[11px] text-[#5C6355]">
                    Only the assigned client for this project can access shared files in their Service Requests tab. Private files are never public.
                  </p>
                </div>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void closeDocModalWithCleanup()}
                  className="min-h-[38px] px-4 py-1.5 glass-btn-secondary rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingDoc}
                  className="min-h-[38px] px-5 py-1.5 findora-btn-coral rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSavingDoc ? 'Saving...' : 'Attach Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ArchitectDashboard;
