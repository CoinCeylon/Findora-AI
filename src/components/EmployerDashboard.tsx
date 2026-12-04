import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { 
  Building2, 
  Briefcase, 
  Users, 
  MapPin, 
  DollarSign, 
  Clock, 
  Plus, 
  Search, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  ExternalLink, 
  RefreshCw,
  Mail,
  Phone,
  FileText,
  UserCheck,
  Check,
  X,
  Edit,
  Trash2,
  Calendar
} from 'lucide-react';
import { JobPosting, JobApplication, EmploymentType, RemoteType, PayPeriod } from '../types';
import { MarketplaceService } from '../services/marketplaceService';
import { SectionLoadError } from './SectionLoadError';
import { getAccountTypeDisplayLabel } from '../data/accountTypes';
import {
  FRIENDLY_LISTINGS_ERROR,
  PortalSectionErrors,
  sanitizeSectionErrors,
  sanitizeUserErrorMessage
} from '../utils/safeErrorMessages';

export const EmployerDashboard: React.FC = () => {
  const { currentUser, setActiveView, signOut } = useApp();
  const { toast, confirmAction } = useFeedback();

  const [activeTab, setActiveTab] = useState<'jobs' | 'applicants' | 'profile'>('jobs');
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<PortalSectionErrors>({});
  const [togglingJobId, setTogglingJobId] = useState<string | null>(null);

  // Job Modal State
  const [isJobModalOpen, setIsJobModalOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCompany, setFormCompany] = useState(currentUser?.requestedStoreName || currentUser?.requestedProviderName || currentUser?.name || '');
  const [formCategory, setFormCategory] = useState('Technology & Software Roles');
  const [formType, setFormType] = useState<EmploymentType>('full_time');
  const [formRemote, setFormRemote] = useState<RemoteType>('on_site');
  const [formCity, setFormCity] = useState(currentUser?.requestedStoreCity || '');
  const [formCurrency, setFormCurrency] = useState('LKR');
  const [formPayMin, setFormPayMin] = useState<number>(0);
  const [formPayMax, setFormPayMax] = useState<number>(0);
  const [formPayPeriod, setFormPayPeriod] = useState<PayPeriod>('month');
  const [formDescription, setFormDescription] = useState('');
  const [formRequirements, setFormRequirements] = useState('');
  const [formBenefits, setFormBenefits] = useState('');
  const [formEmail, setFormEmail] = useState(currentUser?.email || '');
  const [formPhone, setFormPhone] = useState(currentUser?.phone || '');
  const [isSavingJob, setIsSavingJob] = useState(false);

  // Candidate Review / Interview Modal State
  const [reviewingApp, setReviewingApp] = useState<JobApplication | null>(null);
  const [reviewAppStatus, setReviewAppStatus] = useState<string>('shortlisted');
  const [reviewEmployerNotes, setReviewEmployerNotes] = useState('');
  const [reviewInterviewDetails, setReviewInterviewDetails] = useState('');
  const [isSavingAppReview, setIsSavingAppReview] = useState(false);

  // Employer Organization Profile Tab State
  const [profileCompanyName, setProfileCompanyName] = useState(currentUser?.requestedStoreName || currentUser?.requestedProviderName || currentUser?.name || '');
  const [profileIndustry, setProfileIndustry] = useState('');
  const [profileCompanySize, setProfileCompanySize] = useState('11-50');
  const [profileRegNumber, setProfileRegNumber] = useState('');
  const [profileWebsiteUrl, setProfileWebsiteUrl] = useState('');
  const [profileHiringCity, setProfileHiringCity] = useState(currentUser?.requestedStoreCity || '');
  const [profileHrEmail, setProfileHrEmail] = useState(currentUser?.email || '');
  const [profileHrPhone, setProfileHrPhone] = useState(currentUser?.phone || '');
  const [profileDescription, setProfileDescription] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const employerId = currentUser?.id || '';

  const loadData = async () => {
    if (!employerId) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    setIsRefreshing(true);
    setStatusError(null);
    setSectionErrors({});
    try {
      const res = await MarketplaceService.fetchEmployerPortal(employerId);
      if (res.success) {
        setJobs(res.jobs || []);
        setApplications(res.applications || []);
        setSectionErrors(sanitizeSectionErrors(res.sectionErrors) || {});
        if (res.profile) {
          const p = res.profile;
          setProfileCompanyName(p.company_name || p.business_name || currentUser?.requestedProviderName || '');
          setProfileIndustry(p.industry || '');
          setProfileCompanySize(p.company_size || '11-50');
          setProfileRegNumber(p.registration_number || '');
          setProfileWebsiteUrl(p.website_url || '');
          setProfileHiringCity(p.hiring_city || p.address || '');
          setProfileHrEmail(p.hr_contact_email || currentUser?.email || '');
          setProfileHrPhone(p.hr_contact_phone || p.phone || currentUser?.phone || '');
          setProfileDescription(p.company_description || p.description || '');
        }
      } else {
        setStatusError(sanitizeUserErrorMessage(res.error, 'Could not load employer portal data. Please try again.'));
      }
    } catch (err: any) {
      setStatusError(sanitizeUserErrorMessage(err?.message, 'Could not load employer portal data. Please try again.'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [employerId]);

  const handleOpenNewJob = () => {
    setEditingJobId(null);
    setFormTitle('');
    setFormCompany(currentUser?.requestedStoreName || currentUser?.requestedProviderName || currentUser?.name || '');
    setFormCategory('Technology & Software Roles');
    setFormType('full_time');
    setFormRemote('on_site');
    setFormCity(currentUser?.requestedStoreCity || '');
    setFormCurrency('LKR');
    setFormPayMin(0);
    setFormPayMax(0);
    setFormPayPeriod('month');
    setFormDescription('');
    setFormRequirements('');
    setFormBenefits('');
    setFormEmail(currentUser?.email || '');
    setFormPhone(currentUser?.phone || '');
    setIsJobModalOpen(true);
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formCompany.trim() || !formDescription.trim()) {
      setStatusError('Title, Company Name, and Description are required.');
      return;
    }

    setIsSavingJob(true);
    setStatusError(null);
    try {
      const payload: Partial<JobPosting> = {
        id: editingJobId || undefined,
        employer_id: employerId,
        company_name: formCompany.trim(),
        title: formTitle.trim(),
        role_category: formCategory,
        employment_type: formType,
        remote_type: formRemote,
        city: formCity.trim(),
        currency: formCurrency,
        pay_min: formPayMin ? Number(formPayMin) : undefined,
        pay_max: formPayMax ? Number(formPayMax) : undefined,
        pay_period: formPayPeriod,
        description: formDescription.trim(),
        requirements: formRequirements.trim(),
        benefits: formBenefits.trim(),
        contact_email: formEmail.trim(),
        contact_phone: formPhone.trim(),
        status: 'published'
      };

      const res = await MarketplaceService.saveJobPosting(payload);
      if (!res.success) {
        throw new Error(res.error || 'Failed to save job posting.');
      }

      setStatusNotice(editingJobId ? 'Job posting updated successfully.' : 'New role published to marketplace.');
      setIsJobModalOpen(false);
      await loadData();
    } catch (err: any) {
      setStatusError(err.message || 'Error saving job.');
    } finally {
      setIsSavingJob(false);
    }
  };

  const handleChangeJobStatus = async (job: JobPosting, nextStatus: 'published' | 'draft' | 'closed') => {
    setTogglingJobId(job.id);
    setStatusError(null);
    try {
      const res = await MarketplaceService.updateJobStatus(job.id, nextStatus);
      if (!res.success) {
        throw new Error(res.error || 'Failed to update job status.');
      }
      setJobs(prev => prev.map(item => (item.id === job.id ? { ...item, status: nextStatus } : item)));
      setStatusNotice(`"${job.title}" marked as ${nextStatus}.`);
    } catch (err: any) {
      setStatusError(err?.message || 'Error updating job status.');
    } finally {
      setTogglingJobId(null);
    }
  };

  const handleDeleteJob = (job: JobPosting) => {
    void confirmAction({
      title: 'Delete job posting?',
      itemName: job.title,
      itemMeta: `${job.company_name}${job.city ? ` · ${job.city}` : ''}`,
      description: 'Deleting this job removes it from Findora Careers discovery.',
      confirmLabel: 'Delete Job',
      cancelLabel: 'Cancel',
      processingLabel: 'Deleting job...',
      tone: 'danger',
      successTitle: 'Job Deleted',
      successMessage: `"${job.title}" was deleted.`,
      onConfirm: async () => {
        const res = await MarketplaceService.deleteJobPosting(job.id);
        if (!res.success) {
          throw new Error(res.error || 'Could not delete job posting.');
        }
        setJobs(prev => prev.filter(j => j.id !== job.id));
        setStatusNotice('Job posting removed.');
      }
    });
  };

  const handleUpdateAppStatus = async (
    appId: string,
    nextStatus: string,
    notes?: string,
    interviewDetails?: string
  ) => {
    setIsSavingAppReview(true);
    setStatusError(null);
    try {
      const res = await MarketplaceService.updateJobApplicationStatus(appId, nextStatus, notes, interviewDetails);
      if (res.success) {
        setApplications(prev =>
          prev.map(a =>
            a.id === appId
              ? {
                  ...a,
                  status: nextStatus as any,
                  employer_notes: notes ?? (a as any).employer_notes,
                  interview_details: interviewDetails ?? (a as any).interview_details
                }
              : a
          )
        );
        setStatusNotice(`Application marked as ${nextStatus.replace('_', ' ')}.`);
        setReviewingApp(null);
      } else {
        setStatusError(res.error || 'Failed to update application.');
      }
    } catch (err: any) {
      setStatusError(err.message || 'Failed to update application.');
    } finally {
      setIsSavingAppReview(false);
    }
  };

  const handleSaveEmployerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setStatusError(null);
    try {
      const res = await MarketplaceService.saveEmployerProfile({
        company_name: profileCompanyName.trim(),
        industry: profileIndustry.trim(),
        company_size: profileCompanySize,
        registration_number: profileRegNumber.trim(),
        website_url: profileWebsiteUrl.trim(),
        hiring_city: profileHiringCity.trim(),
        hr_contact_email: profileHrEmail.trim(),
        hr_contact_phone: profileHrPhone.trim(),
        company_description: profileDescription.trim()
      });
      if (!res.success) {
        throw new Error(res.error || 'Failed to save employer profile.');
      }
      setStatusNotice('Company & HR profile settings updated.');
      toast.success('Your organization profile has been saved.', {
        title: 'Company Profile Saved',
        dedupeKey: 'employer-profile-saved'
      });
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to save employer profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const reviewingCount = applications.filter(a => a.status === 'under_review' || a.status === 'submitted').length;
  const shortlistedCount = applications.filter(a => a.status === 'shortlisted').length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 text-[#31372B]">
      {/* Top Banner / Header */}
      <div className="findora-glass rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center shrink-0">
            <Building2 className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-[#C93B2B]">
                {getAccountTypeDisplayLabel('employer', 'employer')}
              </span>
              <span className="text-[#5C6355]" aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Verified Employer</span>
              </span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#31372B] mt-1">
              {profileCompanyName || currentUser?.requestedStoreName || currentUser?.requestedProviderName || currentUser?.name || 'Hiring Organization'}
            </h1>
            <p className="text-xs text-[#5C6355] mt-0.5">
              Post open roles, manage requirements, schedule interviews, and review candidate applications.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadData}
            disabled={isRefreshing}
            className="glass-btn-secondary min-h-[40px] p-2.5 rounded-xl cursor-pointer shrink-0"
            title="Refresh portal"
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
            onClick={handleOpenNewJob}
            className="findora-btn-coral min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Post Open Job</span>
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
              <span className="font-semibold">Some company profile details are temporarily unavailable.</span>{' '}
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
          <span className="text-xs font-semibold text-[#5C6355] block">Published Jobs</span>
          <span className="text-2xl font-bold text-[#31372B] mt-1 block tabular-nums">
            {sectionErrors.jobs ? '—' : jobs.length}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.jobs ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.jobs ? 'Unavailable' : 'Active roles'}
          </span>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">Applicants</span>
          <span className="text-2xl font-bold text-[#31372B] mt-1 block tabular-nums">
            {sectionErrors.applications ? '—' : applications.length}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.applications ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.applications ? 'Unavailable' : 'Total candidates'}
          </span>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">Under Review</span>
          <span className="text-2xl font-bold text-amber-700 mt-1 block tabular-nums">
            {sectionErrors.applications ? '—' : reviewingCount}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.applications ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.applications ? 'Unavailable' : 'Awaiting review'}
          </span>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <span className="text-xs font-semibold text-[#5C6355] block">Shortlisted</span>
          <span className="text-2xl font-bold text-[#C93B2B] mt-1 block tabular-nums">
            {sectionErrors.applications ? '—' : shortlistedCount}
          </span>
          <span className={`text-[11px] mt-0.5 block ${sectionErrors.applications ? 'text-red-700 font-medium' : 'text-[#5C6355]'}`}>
            {sectionErrors.applications ? 'Unavailable' : 'Ready for interview'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 gap-1.5 overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab('jobs')}
          className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'jobs'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Job Postings ({jobs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('applicants')}
          className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'applicants'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            Candidate Pipeline ({applications.length}
            {reviewingCount > 0 ? ` · ${reviewingCount} new` : ''})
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
          <Building2 className="w-4 h-4" />
          <span>Company &amp; HR Profile</span>
        </button>
      </div>

      {/* Tab: Jobs */}
      {activeTab === 'jobs' && (
        <div className="space-y-4">
          {jobs.length === 0 ? (
            sectionErrors.jobs ? (
              <SectionLoadError
                title="Job Postings Unavailable"
                message={sectionErrors.jobs || FRIENDLY_LISTINGS_ERROR}
                onRetry={() => void loadData()}
                isRetrying={isRefreshing}
              />
            ) : (
            <div className="findora-glass rounded-3xl p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center mx-auto">
                <Briefcase className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-editorial text-lg font-bold text-[#31372B]">No Jobs Posted Yet</h3>
                <p className="text-xs text-[#5C6355] max-w-md mx-auto">
                  Create your first job listing to recruit full-time, contract, or remote talent.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenNewJob}
                className="findora-btn-coral px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Post Your First Job
              </button>
            </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {jobs.map(j => (
                <div 
                  key={j.id}
                  className="findora-glass glass-card-hover rounded-2xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#C93B2B] capitalize">
                        {j.employment_type.replace('_', ' ')} · {j.remote_type.replace('_', ' ')}
                      </span>
                      {j.pay_min != null && (
                        <span className="text-xs font-bold font-mono text-[#31372B] tabular-nums shrink-0">
                          {j.currency} {j.pay_min.toLocaleString()}{j.pay_max ? ` - ${j.pay_max.toLocaleString()}` : '+'}
                          <span className="text-[10px] font-normal text-[#5C6355]">/{j.pay_period}</span>
                        </span>
                      )}
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-[#31372B] leading-snug">{j.title}</h4>
                      <p className="text-xs font-medium text-[#5C6355]">{j.company_name} {j.city ? `· ${j.city}` : ''}</p>
                    </div>

                    <p className="text-[11px] text-[#5C6355] line-clamp-3 pt-1">
                      {j.description}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`text-xs font-semibold capitalize ${
                        j.status === 'closed'
                          ? 'text-red-700'
                          : j.status === 'draft'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}>
                        {j.status === 'draft' ? 'Paused' : (j.status || 'published')}
                      </span>
                      <span className="text-[#5C6355]" aria-hidden="true">·</span>
                      <span className="text-[11px] font-mono text-[#5C6355] truncate tabular-nums">
                        <strong className="text-[#31372B]">{j.applicant_count || 0}</strong> applied
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={togglingJobId === j.id}
                        onClick={() => handleChangeJobStatus(j, j.status === 'published' ? 'draft' : 'published')}
                        className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#31372B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {togglingJobId === j.id ? '...' : j.status === 'published' ? 'Pause' : 'Publish'}
                      </button>
                      {j.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={togglingJobId === j.id}
                          onClick={() => handleChangeJobStatus(j, 'closed')}
                          className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#5C6355] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          Close
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingJobId(j.id);
                          setFormTitle(j.title);
                          setFormCompany(j.company_name);
                          setFormCategory(j.role_category);
                          setFormType(j.employment_type);
                          setFormRemote(j.remote_type);
                          setFormCity(j.city || '');
                          setFormCurrency(j.currency || 'LKR');
                          setFormPayMin(j.pay_min || 0);
                          setFormPayMax(j.pay_max || 0);
                          setFormPayPeriod(j.pay_period);
                          setFormDescription(j.description);
                          setFormRequirements(j.requirements || '');
                          setFormBenefits(j.benefits || '');
                          setFormEmail(j.contact_email || '');
                          setFormPhone(j.contact_phone || '');
                          setIsJobModalOpen(true);
                        }}
                        className="p-1.5 text-[#C93B2B] hover:bg-[#F95C4B]/10 rounded-lg cursor-pointer transition-colors"
                        title="Edit Job"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteJob(j)}
                        className="p-1.5 text-red-700 hover:bg-red-500/10 rounded-lg cursor-pointer transition-colors"
                        title="Delete Job"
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

      {/* Tab: Candidate Applications */}
      {activeTab === 'applicants' && (
        <div className="findora-glass rounded-2xl overflow-hidden">
          <div className="p-4 flex items-center justify-between">
            <h3 className="font-editorial text-base font-bold text-[#31372B]">Candidate Pipeline &amp; Applications</h3>
            <span className="text-xs font-mono text-[#5C6355] tabular-nums">{applications.length} total</span>
          </div>

          {applications.length === 0 ? (
            sectionErrors.applications ? (
              <div className="p-4">
                <SectionLoadError
                  compact
                  title="Candidate Applications Unavailable"
                  message={sectionErrors.applications || FRIENDLY_LISTINGS_ERROR}
                  onRetry={() => void loadData()}
                  isRetrying={isRefreshing}
                />
              </div>
            ) : (
            <div className="p-12 text-center text-xs text-[#5C6355]">
              No candidate applications received yet.
            </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7EE]/65 backdrop-blur-md text-[#5C6355] text-xs">
                  <tr>
                    <th className="p-3.5 font-semibold">Applicant Name</th>
                    <th className="p-3.5 font-semibold">Contact</th>
                    <th className="p-3.5 font-semibold">Role Applied</th>
                    <th className="p-3.5 font-semibold">Notes &amp; Interview</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map(app => (
                    <tr key={app.id} className="odd:bg-[#FAF7EE]/25 hover:bg-[#FAF7EE]/60 transition-colors">
                      <td className="p-3.5 font-bold text-[#31372B]">
                        <div>{app.applicant_name}</div>
                        {app.experience_summary && (
                          <div className="text-[11px] font-normal text-[#5C6355]">{app.experience_summary}</div>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-[#31372B] tabular-nums">
                        <div>{app.applicant_email}</div>
                        {app.applicant_phone && <div className="text-[11px] text-[#5C6355]">{app.applicant_phone}</div>}
                      </td>
                      <td className="p-3.5 text-[#31372B]">
                        <span className="font-semibold">{app.job?.title || 'Open Position'}</span>
                      </td>
                      <td className="p-3.5 max-w-xs text-[11px] text-[#5C6355] space-y-1">
                        <div>{app.cover_note ? `"${app.cover_note}"` : 'No cover note provided'}</div>
                        {(app as any).interview_details && (
                          <div className="text-[#C93B2B] font-medium">
                            Interview: {(app as any).interview_details}
                          </div>
                        )}
                        {(app as any).employer_notes && (
                          <div className="text-[#31372B]">
                            HR Note: {(app as any).employer_notes}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span className={`text-xs font-semibold capitalize ${
                          app.status === 'hired'
                            ? 'text-emerald-700'
                            : app.status === 'shortlisted'
                            ? 'text-[#C93B2B]'
                            : app.status === 'rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}>
                          {app.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewingApp(app);
                            setReviewAppStatus(app.status || 'shortlisted');
                            setReviewEmployerNotes((app as any).employer_notes || '');
                            setReviewInterviewDetails((app as any).interview_details || '');
                          }}
                          className="glass-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#31372B] cursor-pointer"
                        >
                          Review
                        </button>
                        {app.status !== 'shortlisted' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateAppStatus(app.id, 'shortlisted')}
                            className="findora-btn-coral px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Shortlist
                          </button>
                        )}
                        {app.status !== 'hired' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateAppStatus(app.id, 'hired')}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Hire
                          </button>
                        )}
                        {app.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateAppStatus(app.id, 'rejected')}
                            className="px-2.5 py-1 bg-red-500/10 text-red-700 rounded-lg text-[11px] font-semibold hover:bg-red-500/20 transition-colors cursor-pointer"
                          >
                            Reject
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

      {/* Tab: Company & HR Profile */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveEmployerProfile} className="findora-glass rounded-3xl p-6 sm:p-8 space-y-5 text-xs">
          <div className="pb-2">
            <h3 className="font-editorial text-lg font-bold text-[#31372B]">Company &amp; HR Organization Profile</h3>
            <p className="text-xs text-[#5C6355] mt-0.5">
              Keep your hiring contact details, company size, and industry profile verified for candidates.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Organization / Company Name *</label>
              <input
                type="text"
                required
                value={profileCompanyName}
                onChange={(e) => setProfileCompanyName(e.target.value)}
                placeholder="e.g. Lanka Logistics &amp; Tech Solutions Ltd"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Primary Industry</label>
              <input
                type="text"
                value={profileIndustry}
                onChange={(e) => setProfileIndustry(e.target.value)}
                placeholder="e.g. Logistics, Hospitality, Software, Manufacturing"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Company Size</label>
              <select
                value={profileCompanySize}
                onChange={(e) => setProfileCompanySize(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              >
                <option value="1-10">1 - 10 Employees</option>
                <option value="11-50">11 - 50 Employees</option>
                <option value="51-200">51 - 200 Employees</option>
                <option value="200+">200+ Employees</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Business Registration No</label>
              <input
                type="text"
                value={profileRegNumber}
                onChange={(e) => setProfileRegNumber(e.target.value)}
                placeholder="e.g. PV 00214592"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">HR Contact Email</label>
              <input
                type="email"
                value={profileHrEmail}
                onChange={(e) => setProfileHrEmail(e.target.value)}
                placeholder="careers@company.lk"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">HR Contact Phone</label>
              <input
                type="tel"
                value={profileHrPhone}
                onChange={(e) => setProfileHrPhone(e.target.value)}
                placeholder="+94 11 234 5678"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Hiring Hub / City</label>
              <input
                type="text"
                value={profileHiringCity}
                onChange={(e) => setProfileHiringCity(e.target.value)}
                placeholder="e.g. Colombo 03, Kandy"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Company Website</label>
              <input
                type="url"
                value={profileWebsiteUrl}
                onChange={(e) => setProfileWebsiteUrl(e.target.value)}
                placeholder="https://company.lk"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#31372B] mb-1">Company Overview &amp; Culture</label>
              <textarea
                rows={3}
                value={profileDescription}
                onChange={(e) => setProfileDescription(e.target.value)}
                placeholder="Describe your workplace culture, growth paths, and team mission..."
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
              {isSavingProfile ? 'Saving Profile...' : 'Save Organization Profile'}
            </button>
          </div>
        </form>
      )}

      {/* Candidate Review / Interview Modal */}
      {reviewingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="w-full max-w-md findora-glass-elevated rounded-3xl p-6 space-y-4 text-xs text-[#31372B]">
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-editorial text-lg font-bold text-[#31372B]">Candidate Review &amp; Interview</h3>
              <button type="button" onClick={() => setReviewingApp(null)} className="text-[#5C6355] hover:text-[#31372B] cursor-pointer">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[#5C6355]">
              Candidate: <strong className="text-[#31372B]">{reviewingApp.applicant_name}</strong> · {reviewingApp.job?.title || 'Open Role'}
            </p>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Application Stage</label>
              <select
                value={reviewAppStatus}
                onChange={(e) => setReviewAppStatus(e.target.value)}
                className="glass-input w-full px-3 py-2 rounded-xl"
              >
                <option value="under_review">Under Review</option>
                <option value="shortlisted">Shortlisted for Interview</option>
                <option value="hired">Offer / Hired</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Interview Slot / Meeting Details</label>
              <input
                type="text"
                value={reviewInterviewDetails}
                onChange={(e) => setReviewInterviewDetails(e.target.value)}
                placeholder="e.g. Thu 10:30 AM at Colombo Office / Google Meet"
                className="glass-input w-full px-3 py-2 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#31372B] mb-1">Internal HR Evaluation Notes</label>
              <textarea
                rows={3}
                value={reviewEmployerNotes}
                onChange={(e) => setReviewEmployerNotes(e.target.value)}
                placeholder="Assessment notes, salary band fit, next steps..."
                className="glass-input w-full px-3 py-2 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewingApp(null)}
                className="glass-btn-secondary px-4 py-2 rounded-xl font-semibold cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingAppReview}
                onClick={() =>
                  handleUpdateAppStatus(
                    reviewingApp.id,
                    reviewAppStatus,
                    reviewEmployerNotes.trim(),
                    reviewInterviewDetails.trim()
                  )
                }
                className="findora-btn-coral px-4 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isSavingAppReview ? 'Saving...' : 'Save Update'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post / Edit Job Modal */}
      {isJobModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200">
          <div 
            className="w-full max-w-2xl findora-glass-elevated rounded-3xl p-6 sm:p-7 relative max-h-[92dvh] overflow-y-auto text-[#31372B]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setIsJobModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/5 rounded-lg transition-colors cursor-pointer"
            >
              <XCircle className="w-5 h-5" />
            </button>

            <form onSubmit={handleSaveJob} className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-[#C93B2B]">
                  Job Listing
                </span>
                <h2 className="font-editorial text-2xl font-bold text-[#31372B]">
                  {editingJobId ? 'Edit Job Posting' : 'Post New Employment Opportunity'}
                </h2>
                <p className="text-xs text-[#5C6355]">
                  Describe the role, compensation, and qualifications.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Job Title <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Senior Frontend Engineer, Head Chef, Delivery Fleet Lead"
                    required
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Company / Organization Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formCompany}
                    onChange={(e) => setFormCompany(e.target.value)}
                    placeholder="e.g. Lanka Logistics Ltd"
                    required
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Role Domain / Category <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="Technology & Software Roles">Technology &amp; Software Roles</option>
                    <option value="Retail, Cashier & Store Operations">Retail, Cashier &amp; Store Operations</option>
                    <option value="Trades, Construction & Mechanics">Trades, Construction &amp; Mechanics</option>
                    <option value="Hospitality, Chefs & Restaurant Staff">Hospitality, Chefs &amp; Restaurant Staff</option>
                    <option value="Teaching, Lecturing & School Faculty">Teaching, Lecturing &amp; School Faculty</option>
                    <option value="Logistics, Drivers & Courier">Logistics, Drivers &amp; Courier</option>
                    <option value="Healthcare & Wellness">Healthcare &amp; Wellness</option>
                    <option value="Sales & Customer Support">Sales &amp; Customer Support</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Employment Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="full_time">Full-Time</option>
                    <option value="part_time">Part-Time</option>
                    <option value="contract">Contract</option>
                    <option value="freelance">Freelance / Gig</option>
                    <option value="internship">Internship</option>
                    <option value="temporary">Temporary</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Workplace Type
                  </label>
                  <select
                    value={formRemote}
                    onChange={(e) => setFormRemote(e.target.value as any)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="on_site">On-Site (Physical Location)</option>
                    <option value="remote">Remote (Work from Anywhere)</option>
                    <option value="hybrid">Hybrid (Flexible On-site/Remote)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    City / Location
                  </label>
                  <input
                    type="text"
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    placeholder="e.g. Colombo, Kandy, Galle"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Salary Period
                  </label>
                  <select
                    value={formPayPeriod}
                    onChange={(e) => setFormPayPeriod(e.target.value as any)}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <option value="month">Per Month</option>
                    <option value="hour">Per Hour</option>
                    <option value="day">Per Day</option>
                    <option value="week">Per Week</option>
                    <option value="year">Per Year</option>
                    <option value="project">Per Project</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Min Pay ({formCurrency})
                  </label>
                  <input
                    type="number"
                    value={formPayMin || ''}
                    onChange={(e) => setFormPayMin(e.target.value === '' ? 0 : Number(e.target.value))}
                    placeholder="0"
                    min={0}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-mono tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Max Pay ({formCurrency})
                  </label>
                  <input
                    type="number"
                    value={formPayMax || ''}
                    onChange={(e) => setFormPayMax(e.target.value === '' ? 0 : Number(e.target.value))}
                    placeholder="0"
                    min={0}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Job Description <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Describe daily duties, project scope, team overview..."
                    rows={3}
                    required
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Requirements &amp; Experience
                  </label>
                  <textarea
                    value={formRequirements}
                    onChange={(e) => setFormRequirements(e.target.value)}
                    placeholder="List required skills, experience, certifications..."
                    rows={2}
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsJobModalOpen(false)}
                  disabled={isSavingJob}
                  className="glass-btn-secondary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingJob}
                  className="findora-btn-coral px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  {isSavingJob ? 'Saving Job...' : (editingJobId ? 'Update Role' : 'Publish Job')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
