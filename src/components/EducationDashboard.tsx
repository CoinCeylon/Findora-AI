import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
  GraduationCap, 
  BookOpen, 
  Users, 
  Calendar, 
  Clock, 
  DollarSign, 
  Plus, 
  Search, 
  CheckCircle2, 
  XCircle, 
  Clock3, 
  MapPin, 
  Phone, 
  Mail, 
  RefreshCw, 
  AlertCircle,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  FileText,
  UserCheck,
  Edit,
  Trash2,
  Building2,
  Award,
  MessageSquare
} from 'lucide-react';
import { EducationClass, EducationEnrollment } from '../types';
import { MarketplaceService } from '../services/marketplaceService';
import { ImageKitService } from '../services/imageKitService';
import { ServiceImageUpload } from './ServiceImageUpload';
import { SectionLoadError } from './SectionLoadError';
import { getAccountTypeDisplayLabel } from '../data/accountTypes';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

export const EducationDashboard: React.FC = () => {
  const { currentUser, setActiveView, signOut } = useApp();
  const { toast, confirmAction } = useFeedback();

  const [activeTab, setActiveTab] = useState<'classes' | 'enrollments' | 'profile'>('classes');
  const [classes, setClasses] = useState<EducationClass[]>([]);
  const [enrollments, setEnrollments] = useState<EducationEnrollment[]>([]);
  const [portalProviderId, setPortalProviderId] = useState<string>(currentUser?.providerId || '');
  const [portalProviderType, setPortalProviderType] = useState<string>(currentUser?.providerType || 'tutor');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});
  const [togglingClassId, setTogglingClassId] = useState<string | null>(null);

  // Create / Edit Class Modal
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formTeacherName, setFormTeacherName] = useState(currentUser?.name || '');
  const [formInstitutionName, setFormInstitutionName] = useState(currentUser?.requestedProviderName || '');
  const [formLevel, setFormLevel] = useState<any>('O/L');
  const [formFormat, setFormFormat] = useState<any>('in_person');
  const [formSchedule, setFormSchedule] = useState('');
  const [formFee, setFormFee] = useState<number>(0);
  const [formFeeType, setFormFeeType] = useState<any>('monthly');
  const [formCurrency, setFormCurrency] = useState('LKR');
  const [formMaxStudents, setFormMaxStudents] = useState<number | ''>('');
  const [formSyllabus, setFormSyllabus] = useState('');
  const [formQualifications, setFormQualifications] = useState(currentUser?.qualifications || '');
  const [formCity, setFormCity] = useState(currentUser?.requestedStoreCity || '');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formImageFileId, setFormImageFileId] = useState<string | null>(null);
  const [formImageFilePath, setFormImageFilePath] = useState<string | null>(null);
  const [sessionUploadedImageFileId, setSessionUploadedImageFileId] = useState<string | null>(null);
  const [pendingRemovedImageFileId, setPendingRemovedImageFileId] = useState<string | null>(null);
  const [isUploadingClassImage, setIsUploadingClassImage] = useState(false);
  const [isSavingClass, setIsSavingClass] = useState(false);
  const [brokenClassImages, setBrokenClassImages] = useState<Record<string, boolean>>({});

  // Enrollment Review Modal
  const [reviewingEnrollment, setReviewingEnrollment] = useState<EducationEnrollment | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'accepted' | 'waitlisted' | 'declined'>('accepted');
  const [reviewResponseNote, setReviewResponseNote] = useState('');
  const [isUpdatingEnrollment, setIsUpdatingEnrollment] = useState(false);

  // Tutor / Institute Profile Tab State
  const [profileInstitutionName, setProfileInstitutionName] = useState(currentUser?.requestedProviderName || currentUser?.name || '');
  const [profileSubjects, setProfileSubjects] = useState('');
  const [profileGradeLevels, setProfileGradeLevels] = useState('');
  const [profileTeachingFormat, setProfileTeachingFormat] = useState('hybrid');
  const [profileMaxBatchSize, setProfileMaxBatchSize] = useState<number | ''>(25);
  const [profileWeeklySchedule, setProfileWeeklySchedule] = useState('');
  const [profileBranches, setProfileBranches] = useState('');
  const [profileAccreditation, setProfileAccreditation] = useState(currentUser?.qualifications || '');
  const [profileCity, setProfileCity] = useState(currentUser?.requestedStoreCity || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [profileDescription, setProfileDescription] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const providerId = portalProviderId || currentUser?.providerId || (currentUser?.id ? `sp_${currentUser.id}` : '');
  const eduType: 'tutor' | 'institute' =
    (portalProviderType || currentUser?.providerType || '').toLowerCase() === 'institute'
      ? 'institute'
      : 'tutor';

  const loadData = async () => {
    if (!currentUser?.id) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    setIsRefreshing(true);
    setStatusError(null);
    setSectionErrors({});
    try {
      const requestedId = currentUser?.providerId || portalProviderId || undefined;
      const res = await MarketplaceService.fetchEducationPortal(requestedId);
      if (res.success) {
        setClasses(res.classes || []);
        setEnrollments(res.enrollments || []);
        setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});
        if (res.providerId) {
          setPortalProviderId(res.providerId);
        }
        if (res.providerType) {
          setPortalProviderType(res.providerType);
        }
        if (res.profile) {
          const p = res.profile;
          setProfileInstitutionName(p.center_or_institution_name || p.business_name || currentUser?.requestedProviderName || '');
          setProfileSubjects(Array.isArray(p.subjects) ? p.subjects.join(', ') : (p.subjects || ''));
          setProfileGradeLevels(Array.isArray(p.grade_levels) ? p.grade_levels.join(', ') : (p.grade_levels || ''));
          setProfileTeachingFormat(p.teaching_format || 'hybrid');
          setProfileMaxBatchSize(p.max_batch_size ?? '');
          setProfileWeeklySchedule(p.weekly_schedule || p.operating_hours || '');
          setProfileBranches(p.branches_or_campuses || '');
          setProfileAccreditation(p.accreditation_info || p.qualifications || '');
          setProfileCity(p.city || p.address || '');
          setProfilePhone(p.phone || '');
          setProfileDescription(p.description || '');
        }
      } else {
        setStatusError(sanitizeUserErrorMessage(res.error, 'Could not load education portal data. Please try again.'));
      }
    } catch (err: any) {
      setStatusError(sanitizeUserErrorMessage(err?.message, 'Could not load education portal data. Please try again.'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [currentUser?.id, currentUser?.providerId]);

  const handleOpenNewClass = () => {
    setEditingClassId(null);
    setFormTitle('');
    setFormSubject('');
    setFormTeacherName(currentUser?.name || '');
    setFormInstitutionName(currentUser?.requestedProviderName || '');
    setFormLevel('O/L');
    setFormFormat('in_person');
    setFormSchedule('');
    setFormFee(0);
    setFormFeeType('monthly');
    setFormCurrency('LKR');
    setFormMaxStudents('');
    setFormSyllabus('');
    setFormQualifications(currentUser?.qualifications || '');
    setFormCity(currentUser?.requestedStoreCity || '');
    setFormImageUrl('');
    setFormImageFileId(null);
    setFormImageFilePath(null);
    setSessionUploadedImageFileId(null);
    setPendingRemovedImageFileId(null);
    setIsUploadingClassImage(false);
    setStatusError(null);
    setIsClassModalOpen(true);
  };

  const handleCloseClassModal = () => {
    if (isSavingClass || isUploadingClassImage) return;
    if (sessionUploadedImageFileId && providerId) {
      void ImageKitService.deleteImage(sessionUploadedImageFileId, { providerId }).catch((err) => {
        console.warn('Unsaved class ImageKit cleanup warning:', err);
      });
    }
    setIsClassModalOpen(false);
    setEditingClassId(null);
    setFormImageUrl('');
    setFormImageFileId(null);
    setFormImageFilePath(null);
    setSessionUploadedImageFileId(null);
    setPendingRemovedImageFileId(null);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingClassImage) {
      setStatusError('Please wait for the class image upload to complete before saving.');
      return;
    }
    if (!formTitle.trim() || !formSubject.trim() || !formTeacherName.trim()) {
      setStatusError('Title, Subject, and Instructor Name are required.');
      return;
    }

    setIsSavingClass(true);
    setStatusError(null);

    const trimmedUrl = formImageUrl.trim();
    const sessionFileToRollbackOnFailure = sessionUploadedImageFileId;
    const oldFileToDeleteOnSuccess = pendingRemovedImageFileId;

    const rollbackUnsavedClassImage = async (): Promise<boolean> => {
      if (!sessionFileToRollbackOnFailure || !providerId) return false;
      try {
        await ImageKitService.deleteImage(sessionFileToRollbackOnFailure, { providerId });
        setSessionUploadedImageFileId(null);
        setFormImageUrl('');
        setFormImageFileId(null);
        setFormImageFilePath(null);
        return true;
      } catch (cleanupErr) {
        console.warn('Education class ImageKit rollback failed:', cleanupErr);
        return false;
      }
    };

    try {
      const payload: Partial<EducationClass> = {
        id: editingClassId || undefined,
        provider_id: providerId,
        title: formTitle.trim(),
        subject: formSubject.trim(),
        teacher_name: formTeacherName.trim(),
        institution_name: formInstitutionName.trim() || undefined,
        level: formLevel,
        format: formFormat,
        schedule_details: formSchedule.trim(),
        fee: Number(formFee),
        fee_type: formFeeType,
        currency: formCurrency,
        max_students: formMaxStudents ? Number(formMaxStudents) : undefined,
        syllabus: formSyllabus.trim(),
        qualifications: formQualifications.trim(),
        city: formCity.trim(),
        image_url: (trimmedUrl || null) as any,
        imagekit_file_id: trimmedUrl ? (formImageFileId || null) : null,
        imagekit_file_path: trimmedUrl ? (formImageFilePath || null) : null,
        status: 'active'
      };

      const res = await MarketplaceService.saveEducationClass(payload);
      if (!res.success) {
        throw new Error(res.error || 'Failed to save class.');
      }

      if (oldFileToDeleteOnSuccess && oldFileToDeleteOnSuccess !== formImageFileId && providerId) {
        void ImageKitService.deleteImage(oldFileToDeleteOnSuccess, { providerId }).catch((err) => {
          console.warn('Deferred old class image cleanup warning:', err);
        });
      }

      if (editingClassId) {
        setBrokenClassImages(prev => {
          const copy = { ...prev };
          delete copy[editingClassId];
          return copy;
        });
      }

      setSessionUploadedImageFileId(null);
      setPendingRemovedImageFileId(null);
      setStatusNotice(editingClassId ? 'Class details updated successfully.' : 'New class published to marketplace.');
      setIsClassModalOpen(false);
      await loadData();
    } catch (err: any) {
      const rolledBack = await rollbackUnsavedClassImage();
      const msg = `${err.message || 'Error saving class.'}${rolledBack ? ' Newly uploaded image was rolled back.' : ''}`;
      setStatusError(msg);
      toast.error(msg, { title: 'Could Not Save Class' });
    } finally {
      setIsSavingClass(false);
    }
  };

  const handleToggleClassStatus = async (cls: EducationClass) => {
    const nextStatus = cls.status === 'paused' ? 'active' : 'paused';
    setTogglingClassId(cls.id);
    setStatusError(null);
    try {
      const res = await MarketplaceService.updateEducationClassStatus(cls.id, nextStatus);
      if (!res.success) {
        throw new Error(res.error || 'Could not update class status.');
      }
      setClasses(prev => prev.map(item => (item.id === cls.id ? { ...item, status: nextStatus as any } : item)));
      setStatusNotice(`"${cls.title}" is now ${nextStatus === 'active' ? 'active and accepting students' : 'paused'}.`);
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to change class status.');
    } finally {
      setTogglingClassId(null);
    }
  };

  const handleDeleteClass = (cls: EducationClass) => {
    void confirmAction({
      title: 'Delete class listing?',
      itemName: cls.title,
      itemMeta: `${cls.subject} · ${cls.level}`,
      description: 'Removing this class will hide it from student search and enrollment.',
      confirmLabel: 'Delete Class',
      cancelLabel: 'Cancel',
      processingLabel: 'Removing class...',
      tone: 'danger',
      successTitle: 'Class Removed',
      successMessage: `"${cls.title}" was deleted.`,
      onConfirm: async () => {
        const res = await MarketplaceService.deleteEducationClass(cls.id);
        if (!res.success) {
          throw new Error(res.error || 'Could not delete class.');
        }
        setClasses(prev => prev.filter(c => c.id !== cls.id));
        setStatusNotice('Class deleted.');
      }
    });
  };

  const handleUpdateEnrollment = async (enrollmentId: string, nextStatus: string, responseNote?: string) => {
    setIsUpdatingEnrollment(true);
    setStatusError(null);
    try {
      const res = await MarketplaceService.updateEnrollmentStatus(enrollmentId, nextStatus, responseNote);
      if (res.success) {
        setEnrollments(prev =>
          prev.map(e =>
            e.id === enrollmentId
              ? { ...e, status: nextStatus as any, provider_response: responseNote ?? e.provider_response }
              : e
          )
        );
        setStatusNotice(`Student enrollment marked as ${nextStatus}.`);
        setReviewingEnrollment(null);
        setReviewResponseNote('');
      } else {
        setStatusError(res.error || 'Failed to update enrollment status.');
      }
    } catch (err: any) {
      setStatusError(err.message || 'Failed to update enrollment status.');
    } finally {
      setIsUpdatingEnrollment(false);
    }
  };

  const handleSaveEducationProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setStatusError(null);
    try {
      const res = await MarketplaceService.saveEducationProfile({
        center_or_institution_name: profileInstitutionName.trim(),
        subjects: profileSubjects.split(',').map(s => s.trim()).filter(Boolean),
        grade_levels: profileGradeLevels.split(',').map(s => s.trim()).filter(Boolean),
        teaching_format: profileTeachingFormat,
        max_batch_size: profileMaxBatchSize ? Number(profileMaxBatchSize) : null,
        weekly_schedule: profileWeeklySchedule.trim(),
        branches_or_campuses: profileBranches.trim(),
        accreditation_info: profileAccreditation.trim(),
        city: profileCity.trim(),
        phone: profilePhone.trim(),
        description: profileDescription.trim()
      });
      if (!res.success) {
        throw new Error(res.error || 'Failed to save educator profile.');
      }
      setStatusNotice(
        eduType === 'institute'
          ? 'Study Institute & Branch details saved.'
          : 'Tutor Profile & Credentials saved.'
      );
      toast.success('Your educator profile has been updated.', {
        title: 'Profile Saved',
        dedupeKey: 'education-profile-saved'
      });
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to save educator profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const totalStudents = enrollments.filter(e => e.status === 'accepted').length;
  const pendingRequests = enrollments.filter(e => e.status === 'pending').length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 text-[#31372B]">
      {/* Top Banner / Header */}
      <div className="findora-glass rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center shrink-0">
            {eduType === 'institute' ? <Building2 className="w-7 h-7" /> : <GraduationCap className="w-7 h-7" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-[#C93B2B]">
                {getAccountTypeDisplayLabel('educational_provider', eduType)}
              </span>
              <span className="text-[#5C6355]" aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{eduType === 'institute' ? 'Verified Institute' : 'Verified Tutor'}</span>
              </span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#31372B] mt-1">
              {profileInstitutionName || currentUser?.requestedProviderName || currentUser?.name || 'Education Provider'}
            </h1>
            <p className="text-xs text-[#5C6355] mt-0.5">
              {eduType === 'institute'
                ? 'Manage faculty courses, batch capacities, campus details, and student enrollments.'
                : 'Manage tutoring classes, subject schedules, credentials, and student requests.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadData}
            disabled={isRefreshing}
            className="glass-btn-secondary min-h-[40px] p-2.5 rounded-xl cursor-pointer shrink-0"
            title="Refresh data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#C93B2B]' : 'text-[#5C6355]'}`} />
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Marketplace
          </button>
          <button
            type="button"
            onClick={handleOpenNewClass}
            className="findora-btn-coral min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{eduType === 'institute' ? 'Create Batch / Course' : 'Create Class'}</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-500/10 text-red-700 hover:bg-red-500/20 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Notices */}
      {statusNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/12 text-emerald-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button onClick={() => setStatusNotice(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 text-red-900 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            <span>{statusError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadData}
              className="glass-btn-secondary px-2.5 py-1 rounded-lg text-xs font-semibold text-red-900 cursor-pointer whitespace-nowrap"
            >
              Retry
            </button>
            <button onClick={() => setStatusError(null)} className="text-red-700 hover:text-red-900 cursor-pointer">
              <XCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {(sectionErrors.provider || sectionErrors.details) && (
        <div
          role="alert"
          className="bg-amber-500/12 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Some educator profile details are temporarily unavailable.</span>{' '}
              <span className="text-amber-800">{sectionErrors.provider || sectionErrors.details}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="glass-btn-secondary px-3 py-1 rounded-lg text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">Active Classes</span>
          <span className="text-2xl font-bold text-[#31372B] mt-1 block tabular-nums">
            {sectionErrors.classes ? '—' : classes.length}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.classes ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.classes ? 'Unavailable' : 'Published courses'}
          </span>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">Enrolled Students</span>
          <span className="text-2xl font-bold text-[#31372B] mt-1 block tabular-nums">
            {sectionErrors.enrollments ? '—' : totalStudents}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.enrollments ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.enrollments ? 'Unavailable' : 'Active placements'}
          </span>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">Pending Requests</span>
          <span className="text-2xl font-bold text-amber-700 mt-1 block tabular-nums">
            {sectionErrors.enrollments ? '—' : pendingRequests}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.enrollments ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.enrollments ? 'Unavailable' : 'Awaiting review'}
          </span>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">
            {eduType === 'institute' ? 'Institution Format' : 'Tutoring Mode'}
          </span>
          <span className="text-lg font-bold text-[#C93B2B] mt-1 block capitalize">
            {profileTeachingFormat.replace('_', ' ')}
          </span>
          <span className="text-[11px] text-[#5C6355] mt-0.5 block">
            {eduType === 'institute' ? 'Multi-batch & classroom ready' : '1-on-1 & small-group ready'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 gap-1.5 overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab('classes')}
          className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'classes'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>{eduType === 'institute' ? `Courses & Batches (${classes.length})` : `Classes & Schedules (${classes.length})`}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('enrollments')}
          className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'enrollments'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            Student Enrollments ({enrollments.length}
            {pendingRequests > 0 ? ` · ${pendingRequests} new` : ''})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'profile'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>{eduType === 'institute' ? 'Institute Profile & Branches' : 'Tutor Profile & Credentials'}</span>
        </button>
      </div>

      {/* Tab: Classes & Batches */}
      {activeTab === 'classes' && (
        <div className="space-y-4">
          {classes.length === 0 ? (
            sectionErrors.classes ? (
              <SectionLoadError
                title="Classes Unavailable"
                message={sectionErrors.classes || FRIENDLY_LISTINGS_ERROR}
                onRetry={() => void loadData()}
                isRetrying={isRefreshing}
              />
            ) : (
            <div className="findora-glass rounded-3xl p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-editorial text-lg font-bold text-[#31372B]">No Classes Created Yet</h3>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Publish your class schedule, tuition rates, and student capacity so learners can enroll.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenNewClass}
                className="findora-btn-coral px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Create Your First Class
              </button>
            </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {classes.map(cls => {
                const classImageUrl = cls.image_url || '';
                const showClassImage = Boolean(classImageUrl) && !brokenClassImages[cls.id];
                return (
                <div 
                  key={cls.id}
                  className="findora-glass glass-card-hover rounded-2xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="relative aspect-4/3 w-full rounded-xl overflow-hidden bg-[#E8DEC8]/35">
                      {showClassImage ? (
                        <img
                          src={classImageUrl}
                          alt={cls.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenClassImages(prev => ({ ...prev, [cls.id]: true }))
                          }
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#5C6355] bg-gradient-to-br from-[#FAF7EE] to-[#E8DEC8]/70">
                          <div className="w-9 h-9 rounded-xl glass-surface text-[#C93B2B] flex items-center justify-center shadow-xs">
                            <GraduationCap className="w-4 h-4" />
                          </div>
                          <span className="text-[10px] font-medium text-[#5C6355]">No class banner uploaded</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#C93B2B] capitalize">
                        {cls.level} · {cls.format.replace('_', ' ')}
                      </span>
                      <span className="text-xs font-bold font-mono text-[#31372B] tabular-nums shrink-0">
                        {cls.currency} {cls.fee.toLocaleString()} <span className="text-[10px] font-normal text-[#5C6355]">/{cls.fee_type === 'per_class' ? 'class' : 'mo'}</span>
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-[#31372B] leading-snug">{cls.title}</h4>
                      <p className="text-xs font-medium text-[#5C6355]">{cls.subject} {cls.institution_name ? `· ${cls.institution_name}` : ''}</p>
                    </div>

                    {cls.schedule_details && (
                      <div className="flex items-center gap-1.5 text-xs text-[#5C6355] pt-1">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-[#C93B2B]" />
                        <span className="truncate">{cls.schedule_details}</span>
                      </div>
                    )}

                    {cls.syllabus && (
                      <p className="text-[11px] text-[#5C6355] line-clamp-2 pt-1.5">
                        {cls.syllabus}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`text-xs font-semibold capitalize ${
                        cls.status === 'paused'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}>
                        {cls.status || 'active'}
                      </span>
                      <span className="text-[#5C6355]" aria-hidden="true">·</span>
                      <span className="text-[11px] font-mono text-[#5C6355] truncate tabular-nums">
                        <strong className="text-[#31372B]">{cls.enrolled_count || 0}</strong>{cls.max_students ? `/${cls.max_students}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={togglingClassId === cls.id}
                        onClick={() => handleToggleClassStatus(cls)}
                        className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#31372B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {togglingClassId === cls.id ? '...' : cls.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClassId(cls.id);
                          setFormTitle(cls.title);
                          setFormSubject(cls.subject);
                          setFormTeacherName(cls.teacher_name);
                          setFormInstitutionName(cls.institution_name || '');
                          setFormLevel(cls.level);
                          setFormFormat(cls.format);
                          setFormSchedule(cls.schedule_details || '');
                          setFormFee(cls.fee);
                          setFormFeeType(cls.fee_type);
                          setFormCurrency(cls.currency || 'LKR');
                          setFormMaxStudents(cls.max_students || 30);
                          setFormSyllabus(cls.syllabus || '');
                          setFormQualifications(cls.qualifications || '');
                          setFormCity(cls.city || '');
                          setFormImageUrl(cls.image_url || '');
                          setFormImageFileId(cls.imagekitFileId || cls.imagekit_file_id || null);
                          setFormImageFilePath(cls.imagekitFilePath || cls.imagekit_file_path || null);
                          setSessionUploadedImageFileId(null);
                          setPendingRemovedImageFileId(null);
                          setIsUploadingClassImage(false);
                          setStatusError(null);
                          setIsClassModalOpen(true);
                        }}
                        className="p-1.5 text-[#C93B2B] hover:bg-[#F95C4B]/10 rounded-lg cursor-pointer transition-colors"
                        title="Edit Class"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClass(cls)}
                        className="p-1.5 text-red-700 hover:bg-red-500/10 rounded-lg cursor-pointer transition-colors"
                        title="Delete Class"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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

      {/* Tab: Student Enrollments */}
      {activeTab === 'enrollments' && (
        <div className="findora-glass rounded-2xl overflow-hidden">
          <div className="p-4 flex items-center justify-between">
            <h3 className="font-editorial text-base font-bold text-[#31372B]">Student Placement &amp; Enrollment Requests</h3>
            <span className="text-xs font-mono text-[#5C6355] tabular-nums">{enrollments.length} total</span>
          </div>

          {enrollments.length === 0 ? (
            sectionErrors.enrollments ? (
              <div className="p-4">
                <SectionLoadError
                  compact
                  title="Enrollments Unavailable"
                  message={sectionErrors.enrollments || FRIENDLY_LISTINGS_ERROR}
                  onRetry={() => void loadData()}
                  isRetrying={isRefreshing}
                />
              </div>
            ) : (
            <div className="p-12 text-center text-xs text-[#5C6355]">
              No student enrollment requests received yet.
            </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[#5C6355] text-xs">
                  <tr>
                    <th className="p-3.5 font-semibold">Student / Guardian</th>
                    <th className="p-3.5 font-semibold">Contact</th>
                    <th className="p-3.5 font-semibold">Class</th>
                    <th className="p-3.5 font-semibold">Status &amp; Note</th>
                    <th className="p-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {enrollments.map(enr => (
                    <tr key={enr.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/60 transition-colors">
                      <td className="p-3.5 font-bold text-[#31372B]">
                        <div>{enr.student_name}</div>
                        {enr.guardian_name && (
                          <div className="text-[11px] font-normal text-[#5C6355]">Guardian: {enr.guardian_name}</div>
                        )}
                        {enr.notes && (
                          <div className="text-[11px] text-[#5C6355] italic mt-0.5">&ldquo;{enr.notes}&rdquo;</div>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-[#31372B] tabular-nums">
                        <div>{enr.student_phone}</div>
                        {enr.student_email && <div className="text-[11px] text-[#5C6355]">{enr.student_email}</div>}
                      </td>
                      <td className="p-3.5 text-[#31372B]">
                        <span className="font-semibold">{enr.class?.title || 'Registered Class'}</span>
                      </td>
                      <td className="p-3.5">
                        <span className={`text-xs font-semibold capitalize ${
                          enr.status === 'accepted'
                            ? 'text-emerald-700'
                            : enr.status === 'declined'
                            ? 'text-red-700'
                            : enr.status === 'waitlisted'
                            ? 'text-[#5C6355]'
                            : 'text-amber-700'
                        }`}>
                          {enr.status}
                        </span>
                        {(enr as any).provider_response && (
                          <div className="text-[11px] text-[#C93B2B] mt-1 max-w-xs">
                            Response: {(enr as any).provider_response}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewingEnrollment(enr);
                            setReviewStatus((enr.status === 'waitlisted' || enr.status === 'declined' ? enr.status : 'accepted') as any);
                            setReviewResponseNote((enr as any).provider_response || '');
                          }}
                          className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#31372B] cursor-pointer"
                        >
                          Respond
                        </button>
                        {enr.status !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateEnrollment(enr.id, 'accepted')}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Accept
                          </button>
                        )}
                        {enr.status !== 'declined' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateEnrollment(enr.id, 'declined')}
                            className="px-2.5 py-1 bg-red-500/10 text-red-700 rounded-lg text-[11px] font-semibold hover:bg-red-500/20 transition-colors cursor-pointer"
                          >
                            Decline
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Tutor / Institute Profile & Credentials */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveEducationProfile} className="findora-glass rounded-3xl p-6 sm:p-8 space-y-5 text-xs">
          <div className="pb-2">
            <h3 className="font-editorial text-lg font-bold text-[#31372B]">
              {eduType === 'institute' ? 'Study Institute & Campus Details' : 'Tutor Profile & Academic Credentials'}
            </h3>
            <p className="text-xs text-[#5C6355] mt-0.5">
              {eduType === 'institute'
                ? 'Configure your training centre profile, subject streams, batch limits, and branches.'
                : 'Keep your qualifications, core subjects, tutoring mode, and weekly availability updated for learners.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">
                {eduType === 'institute' ? 'Institute / Training Centre Name *' : 'Tutor Display / Practice Name *'}
              </label>
              <input
                type="text"
                required
                value={profileInstitutionName}
                onChange={(e) => setProfileInstitutionName(e.target.value)}
                placeholder={eduType === 'institute' ? 'e.g. Horizon Academy & Study Centre' : 'e.g. Mr. K. Silva — Combined Maths'}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Contact Phone</label>
              <input
                type="tel"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder="+94 77 123 4567"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Core Subjects (comma-separated)</label>
              <input
                type="text"
                value={profileSubjects}
                onChange={(e) => setProfileSubjects(e.target.value)}
                placeholder="e.g. Combined Maths, Physics, English, ICT"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Grade Tiers / Exam Streams</label>
              <input
                type="text"
                value={profileGradeLevels}
                onChange={(e) => setProfileGradeLevels(e.target.value)}
                placeholder="e.g. O/L, A/L, Grade 6-9, Professional"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Primary Teaching Format</label>
              <select
                value={profileTeachingFormat}
                onChange={(e) => setProfileTeachingFormat(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              >
                <option value="hybrid">Hybrid (In-Person &amp; Online)</option>
                <option value="in_person">In-Person Classroom</option>
                <option value="online">Live Online (Zoom / Meet)</option>
                <option value="one_on_one">1-on-1 Individual Tutoring</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">
                {eduType === 'institute' ? 'Typical Batch Size' : 'Preferred Group Size'}
              </label>
              <input
                type="number"
                min="1"
                value={profileMaxBatchSize}
                onChange={(e) => setProfileMaxBatchSize(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="e.g. 25"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">City / Primary Location</label>
              <input
                type="text"
                value={profileCity}
                onChange={(e) => setProfileCity(e.target.value)}
                placeholder="e.g. Nugegoda, Kandy, Galle"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Weekly Teaching Hours</label>
              <input
                type="text"
                value={profileWeeklySchedule}
                onChange={(e) => setProfileWeeklySchedule(e.target.value)}
                placeholder="e.g. Weekdays 3 PM - 7 PM, Weekends 8 AM - 5 PM"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">
                {eduType === 'institute' ? 'Branches / Campuses & Registration Info' : 'Degrees, Teaching Qualifications & Credentials'}
              </label>
              <input
                type="text"
                value={eduType === 'institute' ? profileBranches : profileAccreditation}
                onChange={(e) =>
                  eduType === 'institute'
                    ? setProfileBranches(e.target.value)
                    : setProfileAccreditation(e.target.value)
                }
                placeholder={
                  eduType === 'institute'
                    ? 'e.g. Nugegoda Main Hall, Gampaha Branch (TVEC / Reg #...)'
                    : 'e.g. B.Sc. (Hons) Mathematics, 8 years A/L marking panel experience'
                }
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Educator Bio &amp; Study Support</label>
              <textarea
                rows={3}
                value={profileDescription}
                onChange={(e) => setProfileDescription(e.target.value)}
                placeholder="Share your teaching approach, past paper coverage, and student outcomes..."
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="findora-btn-coral min-h-[40px] px-5 py-2 font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSavingProfile ? 'Saving Profile...' : 'Save Educator Profile'}
            </button>
          </div>
        </form>
      )}

      {/* Modal: Enrollment Response Note */}
      {reviewingEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="w-full max-w-md findora-glass-elevated rounded-3xl p-6 space-y-4 text-xs text-[#31372B]">
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-editorial text-lg font-bold text-[#31372B]">Respond to Student Enrollment</h3>
              <button type="button" onClick={() => setReviewingEnrollment(null)} className="text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[#5C6355]">
              Student: <strong className="text-[#31372B]">{reviewingEnrollment.student_name}</strong> · {reviewingEnrollment.class?.title || 'Class'}
            </p>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Decision</label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as any)}
                className="glass-input w-full px-3 py-2 rounded-xl"
              >
                <option value="accepted">Accept Placement</option>
                <option value="waitlisted">Waitlist (Next Batch)</option>
                <option value="declined">Decline</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Note / Joining Instructions</label>
              <textarea
                rows={3}
                value={reviewResponseNote}
                onChange={(e) => setReviewResponseNote(e.target.value)}
                placeholder="Share Zoom link schedule, classroom hall, or batch start date..."
                className="glass-input w-full px-3 py-2 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewingEnrollment(null)}
                className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingEnrollment}
                onClick={() => handleUpdateEnrollment(reviewingEnrollment.id, reviewStatus, reviewResponseNote.trim())}
                className="findora-btn-coral px-4 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isUpdatingEnrollment ? 'Saving...' : 'Save Decision'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Class Modal */}
      {isClassModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={handleCloseClassModal}
        >
          <div 
            className="w-full max-w-2xl findora-glass-elevated rounded-3xl p-6 sm:p-7 relative max-h-[92dvh] overflow-y-auto text-[#31372B]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={isSavingClass || isUploadingClassImage}
              onClick={handleCloseClassModal}
              className="absolute top-4 right-4 p-1.5 text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/5 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
              aria-label="Close class dialog"
            >
              <XCircle className="w-5 h-5" />
            </button>

            <form onSubmit={handleSaveClass} className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-[#C93B2B]">
                  Class Editor
                </span>
                <h2 className="font-editorial text-2xl font-bold text-[#31372B]">
                  {editingClassId ? 'Edit Educational Class' : 'Publish New Class or Batch'}
                </h2>
                <p className="text-xs text-[#5C6355]">
                  Set subject, level, schedule, and tuition fees.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Class Title <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. 2026 A/L Combined Mathematics Theory & Revision"
                    required
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Subject <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                    placeholder="e.g. Mathematics, Physics, English"
                    required
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Level / Grade Tier <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={formLevel}
                    onChange={(e) => setFormLevel(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="Primary">Primary (Grade 1 - 5)</option>
                    <option value="Secondary">Secondary (Grade 6 - 9)</option>
                    <option value="O/L">G.C.E. O/L (Grade 10 - 11)</option>
                    <option value="A/L">G.C.E. A/L (Grade 12 - 13)</option>
                    <option value="Undergraduate">Undergraduate / Degree</option>
                    <option value="Vocational">Vocational / Technical</option>
                    <option value="Language">Language &amp; IELTS</option>
                    <option value="Professional">Professional Certification</option>
                    <option value="General">General / All Levels</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Class Format <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={formFormat}
                    onChange={(e) => setFormFormat(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="in_person">In-Person (Classroom / Institute)</option>
                    <option value="online">Online (Live Zoom / Google Meet)</option>
                    <option value="hybrid">Hybrid (Both In-Person &amp; Online)</option>
                    <option value="one_on_one">1-on-1 Private Tuition</option>
                    <option value="group">Small Group (Under 10 Students)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Instructor Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formTeacherName}
                    onChange={(e) => setFormTeacherName(e.target.value)}
                    placeholder="Instructor / Tutor Name"
                    required
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Institution / Academy (Optional)
                  </label>
                  <input
                    type="text"
                    value={formInstitutionName}
                    onChange={(e) => setFormInstitutionName(e.target.value)}
                    placeholder="e.g. Apex Education Institute"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Tuition Fee ({formCurrency})
                  </label>
                  <input
                    type="number"
                    value={formFee || ''}
                    onChange={(e) => setFormFee(e.target.value === '' ? 0 : Number(e.target.value))}
                    placeholder="0"
                    min={0}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-mono tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Fee Frequency
                  </label>
                  <select
                    value={formFeeType}
                    onChange={(e) => setFormFeeType(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="monthly">Monthly Fee</option>
                    <option value="per_class">Per Class / Hour</option>
                    <option value="per_course">Entire Course / Program</option>
                    <option value="free">Free / Community Class</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Batch Capacity (Max Students)
                  </label>
                  <input
                    type="number"
                    value={formMaxStudents}
                    onChange={(e) => setFormMaxStudents(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="e.g. 25"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Schedule &amp; Timings
                  </label>
                  <input
                    type="text"
                    value={formSchedule}
                    onChange={(e) => setFormSchedule(e.target.value)}
                    placeholder="e.g. Sundays 08:30 AM - 12:00 PM (Theory + Paper Class)"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Syllabus Overview &amp; What Students Learn
                  </label>
                  <textarea
                    value={formSyllabus}
                    onChange={(e) => setFormSyllabus(e.target.value)}
                    placeholder="Describe topics covered, past paper practice, study notes..."
                    rows={3}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <ServiceImageUpload
                    uploadType="education"
                    providerId={providerId}
                    disabled={isSavingClass}
                    label="Class Cover Image (Optional)"
                    value={
                      formImageUrl
                        ? {
                            url: formImageUrl,
                            fileId: formImageFileId || undefined,
                            filePath: formImageFilePath || undefined
                          }
                        : null
                    }
                    onUploadStart={() => {
                      setStatusError(null);
                      setIsUploadingClassImage(true);
                    }}
                    onUploadComplete={(asset) => {
                      setIsUploadingClassImage(false);
                      if (sessionUploadedImageFileId && sessionUploadedImageFileId !== asset.fileId && providerId) {
                        void ImageKitService.deleteImage(sessionUploadedImageFileId, { providerId }).catch(() => {});
                      } else if (
                        formImageFileId &&
                        formImageFileId !== sessionUploadedImageFileId &&
                        formImageFileId !== asset.fileId
                      ) {
                        setPendingRemovedImageFileId(formImageFileId);
                      }
                      setFormImageUrl(asset.url);
                      setFormImageFileId(asset.fileId || null);
                      setFormImageFilePath(asset.filePath || null);
                      setSessionUploadedImageFileId(asset.fileId || null);
                    }}
                    onRemove={() => {
                      if (sessionUploadedImageFileId && sessionUploadedImageFileId === formImageFileId && providerId) {
                        void ImageKitService.deleteImage(sessionUploadedImageFileId, { providerId }).catch(() => {});
                        setSessionUploadedImageFileId(null);
                      } else if (formImageFileId) {
                        setPendingRemovedImageFileId(formImageFileId);
                      }
                      setFormImageUrl('');
                      setFormImageFileId(null);
                      setFormImageFilePath(null);
                    }}
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCloseClassModal}
                  disabled={isSavingClass || isUploadingClassImage}
                  className="glass-btn-secondary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingClass || isUploadingClassImage}
                  className="findora-btn-coral px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isUploadingClassImage
                    ? 'Uploading image...'
                    : isSavingClass
                    ? 'Saving Class...'
                    : (editingClassId ? 'Update Class' : 'Publish Class')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
