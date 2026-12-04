import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { UserRole, ProductCategory } from '../types';
import { 
  Lock, 
  Mail, 
  User, 
  Building2, 
  ShoppingBag, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  EyeOff, 
  MapPin,
  Phone,
  KeyRound,
  Info,
  RefreshCw,
  Clock,
  ArrowLeft,
  Check,
  X,
  Car,
  Camera,
  Loader2,
  Upload
} from 'lucide-react';
import { FindoraLogo } from './FindoraLogo';
import { type SriLankaLocationSelection } from './SriLankaCascadingSelector';
import { GoogleMapPinPicker } from './RealGoogleMapPinPicker';
import { AccountTypeSelect } from './AccountTypeSelect';
import { ACCOUNT_TYPE_OPTIONS, AccountTypeOption, RETAIL_CATEGORY_OPTIONS, getAccountTypeOption } from '../data/accountTypes';
import { SuggestCategoryModal } from './SuggestCategoryModal';

type AuthTab = 'sign_in' | 'sign_up' | 'verify_otp' | 'recovery';

export const AuthView: React.FC = () => {
  const { 
    signIn, 
    signUp, 
    resetPassword, 
    updateUserPassword, 
    isPasswordRecovery, 
    setIsPasswordRecovery,
    verificationNotice,
    setVerificationNotice,
    resendVerificationEmail,
    verifyOtp,
    activeView,
    setActiveView,
    location,
    setLocation
  } = useApp();

  // Pending Verification State (saved in sessionStorage to safely survive page refreshes without storing secrets)
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string>(() => {
    try {
      if (typeof window !== 'undefined') {
        return sessionStorage.getItem('findora_pending_verification_email') || '';
      }
    } catch (e) {}
    return '';
  });

  const [pendingVerificationRole, setPendingVerificationRole] = useState<UserRole>(() => {
    try {
      if (typeof window !== 'undefined') {
        return (sessionStorage.getItem('findora_pending_role') as UserRole) || 'customer';
      }
    } catch (e) {}
    return 'customer';
  });

  const [pendingVerificationStoreName, setPendingVerificationStoreName] = useState<string>(() => {
    try {
      if (typeof window !== 'undefined') {
        return sessionStorage.getItem('findora_pending_store_name') || '';
      }
    } catch (e) {}
    return '';
  });

  // Active Auth Tab
  const [activeTab, setActiveTab] = useState<AuthTab>(() => {
    if (isPasswordRecovery || activeView === 'recovery') return 'recovery';
    if (activeView === 'sign_up') return 'sign_up';
    try {
      if (typeof window !== 'undefined' && sessionStorage.getItem('findora_pending_verification_email')) {
        return 'verify_otp';
      }
    } catch (e) {}
    return 'sign_in';
  });

  // Keep activeTab synchronized with global activeView & URL navigation
  useEffect(() => {
    if (activeView === 'sign_up') {
      setActiveTab('sign_up');
    } else if (activeView === 'sign_in' || activeView === 'auth') {
      setActiveTab('sign_in');
    } else if (activeView === 'recovery') {
      setActiveTab('recovery');
    }
  }, [activeView]);

  // OTP Form State
  const [otpCode, setOtpCode] = useState<string>('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [isResending, setIsResending] = useState<boolean>(false);
  const [resendSuccessNotice, setResendSuccessNotice] = useState<string | null>(null);
  const [otpDeliveryStatus, setOtpDeliveryStatus] = useState<string | null>(null);
  const [otpDeliveryNotice, setOtpDeliveryNotice] = useState<string | null>(null);

  // Sign In Form State
  const [signInRole, setSignInRole] = useState<UserRole>('customer');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Sign Up Form State: Searchable multi-service account type selection
  const [selectedAccountType, setSelectedAccountType] = useState<AccountTypeOption>(() => {
    try {
      if (typeof window !== 'undefined') {
        const storedTypeId = sessionStorage.getItem('findora_pending_account_type_id');
        if (storedTypeId) return getAccountTypeOption(storedTypeId);
        const storedRole = sessionStorage.getItem('findora_pending_role');
        if (storedRole === 'admin') return getAccountTypeOption('store');
      }
    } catch (e) {}
    return ACCOUNT_TYPE_OPTIONS[0]; // Customer
  });

  const [signUpRole, setSignUpRole] = useState<UserRole>(() => {
    return 'customer';
  });

  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPhone, setSignUpPhone] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  // Store & Multi-service Provider Onboarding State
  const [signUpStoreName, setSignUpStoreName] = useState('');
  const [signUpStoreCity, setSignUpStoreCity] = useState('');
  const [signUpRetailCategory, setSignUpRetailCategory] = useState<ProductCategory | 'all'>(() => {
    try {
      const storedTypeId = typeof window !== 'undefined' ? sessionStorage.getItem('findora_pending_account_type_id') : null;
      if (storedTypeId) {
        return (getAccountTypeOption(storedTypeId).retailCategory || 'all') as ProductCategory | 'all';
      }
    } catch (_e) {}
    return 'all';
  });
  const [storeLocation, setStoreLocation] = useState<SriLankaLocationSelection | null>(null);
  const [agreeTerms, setAgreeTerms] = useState(true);

  const [signUpProviderName, setSignUpProviderName] = useState('');
  const [signUpServiceRadiusKm, setSignUpServiceRadiusKm] = useState<number>(15);
  const [signUpPricingModel, setSignUpPricingModel] = useState<string>('fixed');
  const [signUpBasePrice, setSignUpBasePrice] = useState<number>(0);
  const [signUpQualifications, setSignUpQualifications] = useState('');
  const [signUpOperatingHours, setSignUpOperatingHours] = useState('');
  const [signUpProfileImageUrl, setSignUpProfileImageUrl] = useState('');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadImageError, setUploadImageError] = useState<string | null>(null);

  // Role-specific fields
  const [deliveryVehicleType, setDeliveryVehicleType] = useState('Motorbike');
  const [deliveryVehicleRegNo, setDeliveryVehicleRegNo] = useState('');
  const [mechanicSpecialties, setMechanicSpecialties] = useState('');
  const [guideLanguages, setGuideLanguages] = useState('');
  const [guideLicenseNo, setGuideLicenseNo] = useState('');
  const [ayurvedicRegNo, setAyurvedicRegNo] = useState('');
  const [pharmacyLicenseNo, setPharmacyLicenseNo] = useState('');
  const [pharmacistName, setPharmacistName] = useState('');
  const [hospitalityType, setHospitalityType] = useState('');
  const [tradeSpecialties, setTradeSpecialties] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');

  // Driver-specific onboarding fields
  const [driverVehicleCategory, setDriverVehicleCategory] = useState<'tuktuk' | 'bike' | 'compact' | 'sedan' | 'van'>('tuktuk');
  const [driverVehicleMake, setDriverVehicleMake] = useState('');
  const [driverVehicleModel, setDriverVehicleModel] = useState('');
  const [driverLicensePlate, setDriverLicensePlate] = useState('');
  const [driverVehicleColor, setDriverVehicleColor] = useState('');
  const [driverDrivingLicense, setDriverDrivingLicense] = useState('');
  const [driverNic, setDriverNic] = useState('');
  const [driverServiceArea, setDriverServiceArea] = useState('');

  // Sync radius & specialty default when account type changes
  const handleAccountTypeChange = (option: AccountTypeOption) => {
    setSelectedAccountType(option);
    setSignUpServiceRadiusKm(option.defaultRadiusKm);
    setSignUpRole(option.accountType === 'customer' ? 'customer' : 'admin');
    if (option.accountType === 'store_admin') {
      setSignUpRetailCategory((option.retailCategory || 'all') as ProductCategory | 'all');
    }
    setErrorMessage(null);
  };

  // ImageKit image uploader for provider logo/profile photo
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setUploadImageError('Image size exceeds 10MB limit.');
      return;
    }
    setIsUploadingImage(true);
    setUploadImageError(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('uploadType', 'provider');
      formData.append('storeId', 'onboarding');
      const res = await fetch('/api/imagekit/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (res.ok && data.success && data.data?.url) {
        setSignUpProfileImageUrl(data.data.url);
      } else {
        setUploadImageError(data.error || 'Failed to upload image. Please try again.');
      }
    } catch (err: any) {
      setUploadImageError(err.message || 'Image upload failed.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Google Maps Pin Selection State
  const [signUpLatitude, setSignUpLatitude] = useState<number | undefined>();
  const [signUpLongitude, setSignUpLongitude] = useState<number | undefined>();
  const [signUpFormattedAddress, setSignUpFormattedAddress] = useState<string>('');
  const [signUpPlaceId, setSignUpPlaceId] = useState<string>('');
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isSuggestCategoryOpen, setIsSuggestCategoryOpen] = useState(false);

  // Password Recovery Form State
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<'request' | 'set_new_password' | 'email_sent' | 'success'>(() => {
    return isPasswordRecovery ? 'set_new_password' : 'request';
  });
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Global UI feedback state
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [duplicateAccountNotice, setDuplicateAccountNotice] = useState<{ email: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Cooldown countdown timer effect
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Sync recovery state from URL or auth listener
  useEffect(() => {
    if (isPasswordRecovery) {
      setActiveTab('recovery');
      setRecoveryStep('set_new_password');
    }
  }, [isPasswordRecovery]);

  // Sync verification notices from URL (e.g. otp_expired)
  useEffect(() => {
    if (verificationNotice) {
      if (verificationNotice.type === 'expired') {
        setActiveTab('verify_otp');
        setErrorMessage(verificationNotice.message);
        if (verificationNotice.email) {
          setPendingVerificationEmail(verificationNotice.email);
        }
      } else if (verificationNotice.type === 'success') {
        if (activeView !== 'sign_up') setActiveTab('sign_in');
        setSuccessMessage(verificationNotice.message);
        if (verificationNotice.email) {
          setSignInEmail(verificationNotice.email);
        }
      }
    }
  }, [verificationNotice, activeView]);

  // Clear messages and sync activeView when switching tabs
  const handleSwitchTab = (tab: AuthTab) => {
    setVerificationNotice(null);
    setActiveTab(tab);
    if (tab === 'sign_in' || tab === 'sign_up' || tab === 'recovery') {
      setActiveView(tab);
    }
    setErrorMessage(null);
    setSuccessMessage(null);
    setInfoNotice(null);
    setDuplicateAccountNotice(null);
    setResendSuccessNotice(null);
    if (tab === 'recovery' && !isPasswordRecovery) {
      setRecoveryStep('request');
    }
  };

  // Change Email Action: returns to sign_up form, keeping email prefilled without active session
  const handleChangeEmail = () => {
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('findora_pending_verification_email');
        sessionStorage.removeItem('findora_pending_role');
        sessionStorage.removeItem('findora_pending_store_name');
        sessionStorage.removeItem('findora_pending_account_type_id');
      }
    } catch (e) {}
    if (pendingVerificationEmail) {
      setSignUpEmail(pendingVerificationEmail);
    }
    setOtpCode('');
    setOtpDeliveryStatus(null);
    setOtpDeliveryNotice(null);
    setErrorMessage(null);
    setSuccessMessage(null);
    setResendSuccessNotice(null);
    setInfoNotice(null);
    setActiveTab('sign_up');
  };

  // Safe resend verification code handler with cooldown
  const handleResendCode = async (targetEmail: string) => {
    const clean = targetEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (resendCooldown > 0 || isResending) return;

    setIsResending(true);
    setErrorMessage(null);
    setResendSuccessNotice(null);

    try {
      const result = await resendVerificationEmail(clean);
      if (result.deliveryStatus) {
        setOtpDeliveryStatus(result.deliveryStatus);
      }
      if (result.deliveryNotice) {
        setOtpDeliveryNotice(result.deliveryNotice);
      }
      if (!result.success) {
        if (result.alreadyConfirmed) {
          setOtpDeliveryStatus(null);
          setOtpDeliveryNotice(null);
          setErrorMessage(result.error || 'This email address is already verified. Please sign in.');
          return;
        }
        setOtpDeliveryStatus(result.deliveryStatus || 'provider_error');
        setOtpDeliveryNotice(result.error || 'The verification email request failed.');
        setErrorMessage(result.error || 'Failed to request verification code.');
        if (result.rateLimited) {
          setResendCooldown(result.cooldownSeconds || 60);
        }
      } else {
        setOtpDeliveryStatus(result.deliveryStatus || 'accepted');
        setOtpDeliveryNotice(result.deliveryNotice || result.message || null);
        setResendSuccessNotice(result.message || `Check your email: Supabase Auth accepted a new verification code request for ${clean}.`);
        setResendCooldown(60); // 60-second provider cooldown window
      }
    } catch (err: any) {
      setOtpDeliveryStatus('provider_error');
      setOtpDeliveryNotice(err?.message || 'Network error while requesting verification code.');
      setErrorMessage(err?.message || 'Error requesting verification code.');
    } finally {
      setIsResending(false);
    }
  };

  // 1. Handle Sign In
  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setInfoNotice(null);

    const cleanEmail = signInEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage('Please enter your email address.');
      return;
    }
    if (!signInPassword) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await signIn(cleanEmail, signInPassword, signInRole);
      if (!result.success) {
        if (result.isEmailUnconfirmed) {
          const emailToVerify = result.unconfirmedEmail || cleanEmail;
          setPendingVerificationEmail(emailToVerify);
          try {
            sessionStorage.setItem('findora_pending_verification_email', emailToVerify);
          } catch (e) {}
          setOtpCode('');
          setResendCooldown(0);
          setOtpDeliveryStatus('unconfirmed_signin');
          setOtpDeliveryNotice(null);
          setResendSuccessNotice(null);
          setActiveTab('verify_otp');
          setErrorMessage('Your account email has not been verified yet. Enter the 6-digit code from your email or click "Resend Code" below.');
        } else {
          setErrorMessage(result.error || 'Authentication failed. Please verify credentials.');
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred during sign in.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Handle Sign Up
  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return; // Prevent duplicate submissions
    setErrorMessage(null);
    setSuccessMessage(null);
    setInfoNotice(null);

    const cleanName = signUpName.trim();
    const cleanEmail = signUpEmail.trim().toLowerCase();

    if (!cleanName) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMessage('Please provide a valid email address.');
      return;
    }

    const isStore = selectedAccountType.accountType === 'store_admin';
    const isProvider = selectedAccountType.accountType === 'service_provider' || selectedAccountType.accountType === 'educational_provider' || selectedAccountType.accountType === 'employer';

    if (isStore && !signUpStoreName.trim()) {
      setErrorMessage('Please provide your Store / Business Name.');
      return;
    }
    if (isStore && (!Number.isFinite(signUpLatitude) || !Number.isFinite(signUpLongitude))) {
      setErrorMessage('Please pin and confirm the physical store location on the map before creating a merchant account.');
      return;
    }
    if (isProvider && !signUpProviderName.trim()) {
      setErrorMessage(`Please provide your business, organization, or trading name for ${selectedAccountType.label}.`);
      return;
    }
    if (selectedAccountType.accountType === 'service_provider' && (!Number.isFinite(signUpLatitude) || !Number.isFinite(signUpLongitude))) {
      setErrorMessage('Please confirm your base operating address on the map to calculate service reach and customer distance.');
      return;
    }
    if (signUpPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (signUpPassword !== signUpConfirmPassword) {
      setErrorMessage('Passwords do not match. Please verify both password fields.');
      return;
    }
    if (!agreeTerms) {
      setErrorMessage('Please agree to the Findora AI service terms & privacy guidelines.');
      return;
    }

    setIsLoading(true);
    try {
      const resolvedRole: UserRole = (selectedAccountType.accountType === 'customer' || selectedAccountType.accountType === 'job_seeker') ? 'customer' : 'admin';
      const result = await signUp({
        name: cleanName,
        email: cleanEmail,
        password: signUpPassword,
        role: resolvedRole,
        accountType: selectedAccountType.accountType,
        providerType: selectedAccountType.providerType,
        providerName: isProvider ? signUpProviderName.trim() : (isStore ? signUpStoreName.trim() : cleanName),
        qualifications: selectedAccountType.providerType === 'driver'
          ? `Driver License: ${driverDrivingLicense} | NIC: ${driverNic} | Vehicle: ${driverVehicleMake} ${driverVehicleModel} (${driverLicensePlate})`
          : (signUpQualifications.trim() || ayurvedicRegNo || pharmacyLicenseNo || guideLicenseNo || undefined),
        categoryDetails: {
          ...(selectedAccountType.providerType === 'driver'
            ? {
                vehicleType: driverVehicleCategory,
                vehicleRegNo: driverLicensePlate,
                driverVehicleCategory,
                driverVehicleMake,
                driverVehicleModel,
                driverLicensePlate,
                driverVehicleColor,
                driverDrivingLicense,
                driverNic,
                driverServiceArea
              }
            : {}),
          ...(isStore && (deliveryVehicleType || deliveryVehicleRegNo)
            ? {
                vehicleType: deliveryVehicleType,
                vehicleRegNo: deliveryVehicleRegNo
              }
            : {}),
          mechanicSpecialties,
          guideLanguages,
          guideLicenseNo,
          ayurvedicRegNo,
          pharmacyLicenseNo,
          pharmacistName,
          hospitalityType,
          tradeSpecialties,
          yearsExperience
        },
        pricingModel: signUpPricingModel,
        basePrice: signUpBasePrice,
        operatingHours: signUpOperatingHours,
        profileImageUrl: signUpProfileImageUrl,
        phoneNumber: signUpPhone.trim() || undefined,
        storeName: isStore ? signUpStoreName.trim() : undefined,
        storeCity: (isStore || isProvider) ? (storeLocation?.city || signUpStoreCity || undefined) : undefined,
        retailCategory: isStore ? signUpRetailCategory : undefined,
        storeLocation: storeLocation || undefined,
        latitude: signUpLatitude,
        longitude: signUpLongitude,
        formattedAddress: signUpFormattedAddress,
        placeId: signUpPlaceId
      });

      if (signUpLatitude && signUpLongitude) {
        setLocation({
          ...location,
          latitude: signUpLatitude,
          longitude: signUpLongitude,
          formattedAddress: signUpFormattedAddress || location.formattedAddress,
          placeId: signUpPlaceId || location.placeId,
          hasPinLocation: true
        });
      }

      if (!result.success) {
        if (result.isExistingUser) {
          setDuplicateAccountNotice({ email: cleanEmail });
          setErrorMessage(null);
        } else {
          setDuplicateAccountNotice(null);
          setErrorMessage(result.error || 'Could not create account.');
        }
      } else {
        setDuplicateAccountNotice(null);
        // Clear password state from memory immediately after submission
        setSignUpPassword('');
        setSignUpConfirmPassword('');

        if (result.requiresEmailConfirmation) {
          const emailToVerify = result.email || cleanEmail;
          setPendingVerificationEmail(emailToVerify);
          setPendingVerificationRole(resolvedRole);
          const businessName = isStore ? signUpStoreName.trim() : (isProvider ? signUpProviderName.trim() : '');
          setPendingVerificationStoreName(businessName);
          try {
            sessionStorage.setItem('findora_pending_verification_email', emailToVerify);
            sessionStorage.setItem('findora_pending_role', resolvedRole);
            sessionStorage.setItem('findora_pending_account_type_id', selectedAccountType.id);
            if (businessName) {
              sessionStorage.setItem('findora_pending_store_name', businessName);
            } else {
              sessionStorage.removeItem('findora_pending_store_name');
            }
          } catch (e) {}
          setOtpCode('');
          setResendCooldown(60);
          setOtpDeliveryStatus(result.deliveryStatus || 'accepted');
          setOtpDeliveryNotice(result.deliveryNotice || null);
          setActiveTab('verify_otp');
          if (result.isPendingMerchant) {
            setInfoNotice(`${selectedAccountType.label} registration submitted. Enter the 6-digit verification code from your email to verify your identity. Your ${selectedAccountType.badge} dashboard will remain pending until approved.`);
          }
        } else {
          setSuccessMessage('Account created successfully! Welcome to Findora AI.');
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Handle OTP Code Verification
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setResendSuccessNotice(null);

    const cleanEmail = pendingVerificationEmail.trim().toLowerCase();
    const cleanToken = otpCode.trim();

    if (!cleanEmail) {
      setErrorMessage('No email address found for verification. Please return to the signup form.');
      return;
    }

    if (!cleanToken) {
      setErrorMessage('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    if (cleanToken.length < 6) {
      setErrorMessage('Please enter the full 6-digit verification code from your email.');
      return;
    }

    if (isVerifyingOtp) return; // Prevent duplicate submissions

    setIsVerifyingOtp(true);
    try {
      const result = await verifyOtp(cleanEmail, cleanToken);
      if (!result.success) {
        setErrorMessage(result.error || 'Invalid or expired verification code. Please check your email or request a new code.');
      } else {
        // Clear pending auth details from session storage upon successful activation
        try {
          sessionStorage.removeItem('findora_pending_verification_email');
          sessionStorage.removeItem('findora_pending_role');
          sessionStorage.removeItem('findora_pending_store_name');
          sessionStorage.removeItem('findora_pending_account_type_id');
        } catch (e) {}
        setSuccessMessage('Account verified successfully! Welcome to Findora AI.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Verification failed due to an unexpected error.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // 4. Handle Password Recovery: Send Reset Email
  const handleRecoveryRequestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setInfoNotice(null);

    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Please enter a valid registered email address.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await resetPassword(cleanEmail);
      if (!result.success) {
        setErrorMessage(result.error || 'Could not send password reset email.');
      } else {
        setRecoveryStep('email_sent');
        setSuccessMessage(`Password recovery email dispatched to ${cleanEmail}. Please open the link in the email to set a new password.`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error requesting password reset.');
    } finally {
      setIsLoading(false);
    }
  };

  // 5. Handle Password Recovery: Submit New Password
  const handleRecoverySubmitNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await updateUserPassword(newPassword);
      if (res.success) {
        setRecoveryStep('success');
        setIsPasswordRecovery(false);
        setSuccessMessage('Password updated successfully! Your account password has been secured in Supabase.');
      } else {
        setErrorMessage(res.error || 'Password update failed.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={`py-6 sm:py-10 px-4 sm:px-6 lg:px-8 mx-auto w-full flex flex-col justify-center text-[#31372B] transition-all ${activeTab === 'sign_up' ? 'max-w-3xl' : 'max-w-xl'}`}>
      {/* Top Return to Store Link */}
      <div className="w-full text-left mb-4">
        <button
          onClick={() => setActiveView('home')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#31372B] hover:text-[#C93B2B] glass-btn-secondary px-3.5 py-2 min-h-[40px] rounded-xl cursor-pointer whitespace-nowrap"
        >
          <span>&larr;</span>
          <span>Return Home</span>
        </button>
      </div>

      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-1">
        <div className="flex justify-center mb-1">
          <FindoraLogo variant="glassBadge" size="xl" showTagline className="justify-center" />
        </div>
      </div>

      {/* Main Auth Container */}
      <div className={`mt-6 sm:mx-auto sm:w-full ${activeTab === 'sign_up' ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}>
        <div className={`findora-glass-elevated rounded-3xl space-y-6 text-[#31372B] ${activeTab === 'sign_up' ? 'py-6 px-5 sm:py-8 sm:px-9' : 'py-8 px-6 sm:px-10'}`}>
          
          {/* Top Mode Tabs */}
          <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#F6F4F1]/45 backdrop-blur-xl text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleSwitchTab('sign_in')}
              className={`flex-1 px-3 py-2.5 min-h-[44px] rounded-xl text-center transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sign_in' 
                  ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' 
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('sign_up')}
              className={`flex-1 px-3 py-2.5 min-h-[44px] rounded-xl text-center transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sign_up' 
                  ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' 
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
              }`}
            >
              Create Account
            </button>
            {activeTab === 'verify_otp' && (
              <button
                type="button"
                onClick={() => handleSwitchTab('verify_otp')}
                className="flex-1 px-3 py-2.5 min-h-[44px] rounded-xl text-center findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                Verify Code
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSwitchTab('recovery')}
              className={`flex-1 px-3 py-2.5 min-h-[44px] rounded-xl text-center transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'recovery' 
                  ? 'findora-btn-obsidian text-[#FAF7EE] font-bold shadow-sm' 
                  : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
              }`}
            >
              Reset Password
            </button>
          </div>

          {/* Validation & Error Alerts */}
          {errorMessage && (
            <div className="p-3.5 bg-red-500/10 backdrop-blur-md rounded-xl text-xs text-red-900 flex items-start gap-2.5 shadow-[0_8px_22px_-10px_rgba(220,38,38,0.22)] animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-emerald-500/12 backdrop-blur-md text-emerald-900 rounded-xl text-xs flex items-start gap-2.5 shadow-[0_8px_22px_-10px_rgba(16,185,129,0.22)] animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{successMessage}</span>
            </div>
          )}

          {infoNotice && (
            <div className="p-3.5 glass-surface rounded-xl text-xs text-[#31372B] flex items-start gap-2.5 animate-in fade-in">
              <Info className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{infoNotice}</span>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 1: SIGN IN FORM */}
          {/* ========================================================== */}
          {activeTab === 'sign_in' && (
            <form onSubmit={handleSignInSubmit} className="space-y-5 text-xs">
              {/* Role Indicator / Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#5C6355]">
                  Account Type
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 glass-surface rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSignInRole('customer')}
                    className={`min-h-[40px] py-2.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      signInRole === 'customer' 
                        ? 'findora-btn-coral' 
                        : 'text-[#5C6355] hover:text-[#31372B]'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Customer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignInRole('admin')}
                    className={`min-h-[40px] py-2.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      signInRole === 'admin' 
                        ? 'findora-btn-coral' 
                        : 'text-[#5C6355] hover:text-[#31372B]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Business / Provider</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#5C6355]">
                  {signInRole === 'customer' 
                    ? 'Browse local stores, discover services, and place orders.' 
                    : 'Manage store inventory, POS billing, services, or job listings.'}
                </p>
              </div>

              {/* Email Address */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-[#31372B]">Email Address</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#5C6355] z-10">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full min-h-[44px] pl-9 pr-3 py-2.5 glass-input text-xs placeholder-[#5C6355]/70"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block font-semibold text-[#31372B]">Password</label>
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('recovery')}
                    className="text-[11px] font-semibold text-[#C93B2B] hover:text-[#F95C4B] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#5C6355] z-10">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showSignInPassword ? 'text' : 'password'}
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="w-full min-h-[44px] pl-9 pr-10 py-2.5 glass-input text-xs placeholder-[#5C6355]/70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignInPassword(!showSignInPassword)}
                    aria-label={showSignInPassword ? "Hide password" : "Show password"}
                    title={showSignInPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                  >
                    {showSignInPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember me & Portal Notice */}
              <div className="flex items-center justify-between text-xs text-[#5C6355]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#F95C4B]"
                  />
                  <span>Keep session active</span>
                </label>
                <span className="text-[11px] text-[#5C6355]">
                  Role: <strong className="text-[#31372B]">{signInRole === 'admin' ? 'Business' : 'Customer'}</strong>
                </span>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] py-3 findora-btn-coral rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <span>Signing in...</span>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* ========================================================== */}
          {/* TAB 2: SIGN UP / CREATE ACCOUNT FORM */}
          {/* ========================================================== */}
          {activeTab === 'sign_up' && (() => {
            const isStoreAccount = selectedAccountType.accountType === 'store_admin';
            const isDriverAccount = selectedAccountType.accountType === 'driver' || selectedAccountType.providerType === 'driver';
            const isStandardProviderAccount =
              selectedAccountType.accountType === 'service_provider' ||
              selectedAccountType.accountType === 'educational_provider' ||
              selectedAccountType.accountType === 'employer';
            const showBusinessSection = isStoreAccount || isStandardProviderAccount || isDriverAccount;
            const showLocationSection =
              selectedAccountType.accountType === 'customer' ||
              isStoreAccount ||
              isStandardProviderAccount ||
              isDriverAccount;
            const isLocationRequired = isStoreAccount || selectedAccountType.accountType === 'service_provider';
            const hasConfirmMismatch =
              signUpConfirmPassword.length > 0 && signUpPassword !== signUpConfirmPassword;

            const inputClass =
              'w-full min-h-[44px] px-3.5 py-2.5 glass-input text-sm placeholder-[#5C6355]/70';
            const iconInputClass =
              'w-full min-h-[44px] pl-10 pr-3.5 py-2.5 glass-input text-sm placeholder-[#5C6355]/70';
            const labelClass = 'block text-[13px] font-semibold text-[#31372B]';

            return (
              <form onSubmit={handleSignUpSubmit} className="space-y-7 text-sm">
                {/* Form Title & Account Type Selector */}
                <div className="space-y-4">
                  <div>
                    <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#31372B] tracking-tight">
                      Create your Findora account
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5C6355] mt-1">
                      Select an account type to show only the fields needed for your profile.
                    </p>
                  </div>

                  {/* Duplicate Account Resolution Card */}
                  {duplicateAccountNotice && (
                    <div className="p-4 bg-amber-500/12 backdrop-blur-md rounded-xl space-y-3 shadow-[0_8px_22px_-10px_rgba(245,158,11,0.22)] animate-in fade-in">
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <h4 className="font-bold text-amber-950 text-sm">Account already exists</h4>
                          <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
                            An account registered with <strong className="text-amber-950 break-all">{duplicateAccountNotice.email}</strong> is already present in Findora.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSignInEmail(duplicateAccountNotice.email);
                            setDuplicateAccountNotice(null);
                            handleSwitchTab('sign_in');
                          }}
                          className="flex-1 min-h-[40px] py-2 px-3 findora-btn-coral rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>Sign In Now</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRecoveryEmail(duplicateAccountNotice.email);
                            setDuplicateAccountNotice(null);
                            handleSwitchTab('recovery');
                          }}
                          className="flex-1 min-h-[40px] py-2 px-3 glass-btn-secondary rounded-xl font-semibold text-xs cursor-pointer text-center"
                        >
                          Reset Password
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const target = duplicateAccountNotice.email;
                            setPendingVerificationEmail(target);
                            try {
                              sessionStorage.setItem('findora_pending_verification_email', target);
                            } catch (e) {}
                            setOtpCode('');
                            setOtpDeliveryStatus('unconfirmed_signin');
                            setOtpDeliveryNotice(null);
                            setDuplicateAccountNotice(null);
                            setActiveTab('verify_otp');
                            handleResendCode(target);
                          }}
                          className="min-h-[40px] py-2 px-3 glass-btn-secondary rounded-xl font-semibold text-xs cursor-pointer text-center"
                        >
                          Resend Code
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Searchable Account Type Selection */}
                  <AccountTypeSelect
                    value={selectedAccountType.id}
                    onChange={handleAccountTypeChange}
                    disabled={isLoading}
                    onSuggestCategory={() => setIsSuggestCategoryOpen(true)}
                  />
                </div>

                {/* ================================================== */}
                {/* SECTION 1: ACCOUNT DETAILS                         */}
                {/* ================================================== */}
                <section className="pt-2 space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-editorial text-base font-semibold text-[#31372B]">Account details</h3>
                    <span className="text-xs text-[#5C6355]">* Required</span>
                  </div>

                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <label htmlFor="signup-full-name" className={labelClass}>
                      Full Name <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6355] z-10">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        id="signup-full-name"
                        type="text"
                        value={signUpName}
                        onChange={(e) => setSignUpName(e.target.value)}
                        placeholder={selectedAccountType.placeholderName ? `Your Name (${selectedAccountType.placeholderName})` : 'Enter your full name'}
                        required
                        className={iconInputClass}
                      />
                    </div>
                  </div>

                  {/* Email & Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <label htmlFor="signup-email" className={labelClass}>
                        Email Address <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6355] z-10">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          id="signup-email"
                          type="email"
                          value={signUpEmail}
                          onChange={(e) => {
                            setSignUpEmail(e.target.value);
                            if (duplicateAccountNotice) setDuplicateAccountNotice(null);
                          }}
                          placeholder="you@example.com"
                          required
                          className={iconInputClass}
                        />
                      </div>
                      <p className="text-xs text-[#5C6355]">
                        We&apos;ll send a 6-digit verification code here.
                      </p>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <label htmlFor="signup-phone" className={labelClass}>
                        Phone Number{' '}
                        {selectedAccountType.accountType !== 'customer' ? (
                          <span className="text-red-600">*</span>
                        ) : (
                          <span className="font-normal text-[#5C6355]">(Optional)</span>
                        )}
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6355] z-10">
                          <Phone className="w-4 h-4" />
                        </div>
                        <input
                          id="signup-phone"
                          type="tel"
                          value={signUpPhone}
                          onChange={(e) => setSignUpPhone(e.target.value)}
                          placeholder="e.g. +94 77 123 4567"
                          required={selectedAccountType.accountType !== 'customer'}
                          className={iconInputClass}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* ================================================== */}
                {/* SECTION 2: BUSINESS / SERVICE DETAILS              */}
                {/* ================================================== */}
                {showBusinessSection && (
                  <section className="pt-2 space-y-5">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-editorial text-base font-semibold text-[#31372B]">
                        Business / service details
                      </h3>
                      <span className="text-xs font-semibold text-[#C93B2B]">
                        {selectedAccountType.badge}
                      </span>
                    </div>

                    {/* Retail Store Merchant Fields */}
                    {isStoreAccount && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <label htmlFor="signup-store-name" className={labelClass}>
                            Store / Business Name <span className="text-red-600">*</span>
                          </label>
                          <input
                            id="signup-store-name"
                            type="text"
                            value={signUpStoreName}
                            onChange={(e) => setSignUpStoreName(e.target.value)}
                            placeholder={selectedAccountType.placeholderName || 'e.g. Colombo Artisan Provisions'}
                            required
                            className={inputClass}
                          />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                          <label htmlFor="signup-retail-category" className={labelClass}>
                            Primary Retail Category <span className="text-red-600">*</span>
                          </label>
                          <select
                            id="signup-retail-category"
                            value={signUpRetailCategory}
                            onChange={(e) => setSignUpRetailCategory(e.target.value as ProductCategory | 'all')}
                            className={inputClass}
                          >
                            {RETAIL_CATEGORY_OPTIONS.map(opt => (
                              <option key={opt.id} value={opt.id}>{opt.label}</option>
                            ))}
                          </select>
                          <p className="text-xs text-[#5C6355]">
                            Sets your default catalog taxonomy.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Service, Educational, Employer & Driver Fields */}
                    {(isStandardProviderAccount || isDriverAccount) && (
                      <div className="space-y-5">
                        {/* Business / Trading Name */}
                        <div className="space-y-1.5">
                          <label htmlFor="signup-provider-name" className={labelClass}>
                            {selectedAccountType.accountType === 'educational_provider' ? (
                              <>
                                Institute, Academy, or Educator Name <span className="text-red-600">*</span>
                              </>
                            ) : selectedAccountType.accountType === 'employer' ? (
                              <>
                                Company / Organization Name <span className="text-red-600">*</span>
                              </>
                            ) : isDriverAccount ? (
                              <>
                                Trading or Fleet Name{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </>
                            ) : (
                              <>
                                Business / Trading Name <span className="text-red-600">*</span>
                              </>
                            )}
                          </label>
                          <input
                            id="signup-provider-name"
                            type="text"
                            value={signUpProviderName}
                            onChange={(e) => setSignUpProviderName(e.target.value)}
                            placeholder={selectedAccountType.placeholderName}
                            required={isStandardProviderAccount}
                            className={inputClass}
                          />
                        </div>

                        {/* Specialized Role Fields */}
                        {selectedAccountType.providerType === 'driver' && (
                          <div className="p-4 glass-surface rounded-2xl space-y-4">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-[13px] font-bold text-[#31372B]">
                                <Car className="w-4 h-4 text-[#F95C4B] shrink-0" />
                                <span>Driver credentials &amp; vehicle registration</span>
                              </div>
                              <span className="text-xs font-medium text-[#5C6355]">
                                Approval required
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-1.5 min-w-0">
                                <label htmlFor="signup-driver-category" className={labelClass}>
                                  Vehicle Category <span className="text-red-600">*</span>
                                </label>
                                <select
                                  id="signup-driver-category"
                                  value={driverVehicleCategory}
                                  onChange={(e) => setDriverVehicleCategory(e.target.value as any)}
                                  className={inputClass}
                                >
                                  <option value="tuktuk">Tuk-Tuk (Three-Wheeler)</option>
                                  <option value="bike">Motorbike / Scooter</option>
                                  <option value="compact">Compact / Mini Car (e.g. Wagon R)</option>
                                  <option value="sedan">Sedan (e.g. Prius, Axio)</option>
                                  <option value="van">Passenger Van (e.g. KDH)</option>
                                </select>
                              </div>

                              <div className="space-y-1.5 min-w-0">
                                <label htmlFor="signup-driver-plate" className={labelClass}>
                                  Vehicle Registration Plate <span className="text-red-600">*</span>
                                </label>
                                <input
                                  id="signup-driver-plate"
                                  type="text"
                                  required
                                  value={driverLicensePlate}
                                  onChange={(e) => setDriverLicensePlate(e.target.value.toUpperCase())}
                                  placeholder="e.g. WP BBD-4892"
                                  className={`${inputClass} font-mono uppercase`}
                                />
                              </div>

                              <div className="space-y-1.5 min-w-0">
                                <label htmlFor="signup-driver-make" className={labelClass}>
                                  Vehicle Make &amp; Model <span className="text-red-600">*</span>
                                </label>
                                <div className="grid grid-cols-2 gap-2.5">
                                  <input
                                    id="signup-driver-make"
                                    type="text"
                                    required
                                    value={driverVehicleMake}
                                    onChange={(e) => setDriverVehicleMake(e.target.value)}
                                    placeholder="Make (e.g. Bajaj)"
                                    aria-label="Vehicle Make"
                                    className={inputClass}
                                  />
                                  <input
                                    id="signup-driver-model"
                                    type="text"
                                    required
                                    value={driverVehicleModel}
                                    onChange={(e) => setDriverVehicleModel(e.target.value)}
                                    placeholder="Model (e.g. RE 4S)"
                                    aria-label="Vehicle Model"
                                    className={inputClass}
                                  />
                                </div>
                              </div>

                              <div className="space-y-1.5 min-w-0">
                                <label htmlFor="signup-driver-color" className={labelClass}>
                                  Vehicle Color <span className="font-normal text-[#5C6355]">(Optional)</span>
                                </label>
                                <input
                                  id="signup-driver-color"
                                  type="text"
                                  value={driverVehicleColor}
                                  onChange={(e) => setDriverVehicleColor(e.target.value)}
                                  placeholder="e.g. Red, Black, White, Blue"
                                  className={inputClass}
                                />
                              </div>

                              <div className="space-y-1.5 min-w-0">
                                <label htmlFor="signup-driver-license" className={labelClass}>
                                  Driving License Number <span className="text-red-600">*</span>
                                </label>
                                <input
                                  id="signup-driver-license"
                                  type="text"
                                  required
                                  value={driverDrivingLicense}
                                  onChange={(e) => setDriverDrivingLicense(e.target.value.toUpperCase())}
                                  placeholder="e.g. B1234567"
                                  className={`${inputClass} font-mono uppercase`}
                                />
                              </div>

                              <div className="space-y-1.5 min-w-0">
                                <label htmlFor="signup-driver-nic" className={labelClass}>
                                  National Identity Card (NIC) <span className="text-red-600">*</span>
                                </label>
                                <input
                                  id="signup-driver-nic"
                                  type="text"
                                  required
                                  value={driverNic}
                                  onChange={(e) => setDriverNic(e.target.value.toUpperCase())}
                                  placeholder="e.g. 199012345678 or 901234567V"
                                  className={`${inputClass} font-mono uppercase`}
                                />
                              </div>

                              <div className="sm:col-span-2 space-y-1.5">
                                <label htmlFor="signup-driver-area" className={labelClass}>
                                  Primary Operating Area <span className="font-normal text-[#5C6355]">(Optional)</span>
                                </label>
                                <input
                                  id="signup-driver-area"
                                  type="text"
                                  value={driverServiceArea}
                                  onChange={(e) => setDriverServiceArea(e.target.value)}
                                  placeholder="e.g. Colombo City &amp; Western Province"
                                  className={inputClass}
                                />
                              </div>
                            </div>

                            <p className="text-xs text-[#5C6355] leading-relaxed">
                              Driver accounts remain pending verification until your vehicle and license details are reviewed.
                            </p>
                          </div>
                        )}

                        {selectedAccountType.providerType === 'delivery' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-delivery-vehicle" className={labelClass}>
                                Primary Vehicle
                              </label>
                              <select
                                id="signup-delivery-vehicle"
                                value={deliveryVehicleType}
                                onChange={(e) => setDeliveryVehicleType(e.target.value)}
                                className={inputClass}
                              >
                                <option value="Motorbike">Motorbike / Scooter</option>
                                <option value="Three-Wheeler">Three-Wheeler / Tuk</option>
                                <option value="Van">Delivery Van</option>
                                <option value="Lorry">Light Commercial Lorry / Truck</option>
                              </select>
                            </div>
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-delivery-reg" className={labelClass}>
                                Vehicle Reg Number <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-delivery-reg"
                                type="text"
                                value={deliveryVehicleRegNo}
                                onChange={(e) => setDeliveryVehicleRegNo(e.target.value)}
                                placeholder="e.g. WP BBD-4892"
                                className={`${inputClass} font-mono uppercase`}
                              />
                            </div>
                          </div>
                        )}

                        {selectedAccountType.providerType === 'mechanic' && (
                          <div className="space-y-1.5">
                            <label htmlFor="signup-mechanic-specialties" className={labelClass}>
                              Repair Capabilities &amp; Vehicle Specialization{' '}
                              <span className="font-normal text-[#5C6355]">(Optional)</span>
                            </label>
                            <input
                              id="signup-mechanic-specialties"
                              type="text"
                              value={mechanicSpecialties}
                              onChange={(e) => setMechanicSpecialties(e.target.value)}
                              placeholder="e.g. Japanese Cars, Diesel Engines, Motorcycle Tune-up, Roadside Battery Assist"
                              className={inputClass}
                            />
                          </div>
                        )}

                        {selectedAccountType.providerType === 'guide' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-guide-license" className={labelClass}>
                                SLTDA License / Reg No{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-guide-license"
                                type="text"
                                value={guideLicenseNo}
                                onChange={(e) => setGuideLicenseNo(e.target.value)}
                                placeholder="e.g. SLTDA/CH/2024/098"
                                className={`${inputClass} font-mono`}
                              />
                            </div>
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-guide-languages" className={labelClass}>
                                Languages Spoken{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-guide-languages"
                                type="text"
                                value={guideLanguages}
                                onChange={(e) => setGuideLanguages(e.target.value)}
                                placeholder="e.g. English, Sinhala, German, French"
                                className={inputClass}
                              />
                            </div>
                          </div>
                        )}

                        {selectedAccountType.providerType === 'ayurvedic' && (
                          <div className="space-y-1.5">
                            <label htmlFor="signup-ayurvedic-reg" className={labelClass}>
                              Ayurvedic Medical Council Registration{' '}
                              <span className="font-normal text-[#5C6355]">(Optional)</span>
                            </label>
                            <input
                              id="signup-ayurvedic-reg"
                              type="text"
                              value={ayurvedicRegNo}
                              onChange={(e) => setAyurvedicRegNo(e.target.value)}
                              placeholder="e.g. AMC-8942"
                              className={`${inputClass} font-mono`}
                            />
                          </div>
                        )}

                        {selectedAccountType.providerType === 'pharmacy' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-pharmacy-license" className={labelClass}>
                                NMRA License No{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-pharmacy-license"
                                type="text"
                                value={pharmacyLicenseNo}
                                onChange={(e) => setPharmacyLicenseNo(e.target.value)}
                                placeholder="e.g. NMRA/PH/2025/110"
                                className={`${inputClass} font-mono`}
                              />
                            </div>
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-pharmacist-name" className={labelClass}>
                                Supervising Pharmacist{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-pharmacist-name"
                                type="text"
                                value={pharmacistName}
                                onChange={(e) => setPharmacistName(e.target.value)}
                                placeholder="e.g. B.Pharm. D.L. Perera"
                                className={inputClass}
                              />
                            </div>
                          </div>
                        )}

                        {selectedAccountType.providerType === 'hospitality' && (
                          <div className="space-y-1.5">
                            <label htmlFor="signup-hospitality-type" className={labelClass}>
                              Hospitality &amp; Culinary Profile{' '}
                              <span className="font-normal text-[#5C6355]">(Optional)</span>
                            </label>
                            <input
                              id="signup-hospitality-type"
                              type="text"
                              value={hospitalityType}
                              onChange={(e) => setHospitalityType(e.target.value)}
                              placeholder="e.g. Authentic Ceylon Seafood Bistro &amp; Villa"
                              className={inputClass}
                            />
                          </div>
                        )}

                        {['carpenter', 'architect', 'engineer', 'labour', 'beauty_parlour', 'salon', 'other'].includes(
                          selectedAccountType.providerType || ''
                        ) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-trade-specialties" className={labelClass}>
                                Specialties / Focus{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-trade-specialties"
                                type="text"
                                value={tradeSpecialties}
                                onChange={(e) => setTradeSpecialties(e.target.value)}
                                placeholder="e.g. Bridal Dressing, Facials, Hair Styling"
                                className={inputClass}
                              />
                            </div>
                            <div className="space-y-1.5 min-w-0">
                              <label htmlFor="signup-years-experience" className={labelClass}>
                                Years of Experience{' '}
                                <span className="font-normal text-[#5C6355]">(Optional)</span>
                              </label>
                              <input
                                id="signup-years-experience"
                                type="text"
                                value={yearsExperience}
                                onChange={(e) => setYearsExperience(e.target.value)}
                                placeholder="e.g. 8 years"
                                className={inputClass}
                              />
                            </div>
                          </div>
                        )}

                        {/* Pricing Model & Base Price */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5 min-w-0">
                            <label htmlFor="signup-pricing-model" className={labelClass}>
                              Pricing Model
                            </label>
                            <select
                              id="signup-pricing-model"
                              value={signUpPricingModel}
                              onChange={(e) => setSignUpPricingModel(e.target.value)}
                              className={inputClass}
                            >
                              <option value="fixed">Fixed Rate</option>
                              <option value="hourly">Hourly Rate (per hour)</option>
                              <option value="per_km">Per Kilometer (Delivery / Transport)</option>
                              <option value="quote">Custom Quote Request</option>
                              <option value="consultation">Consultation Fee</option>
                            </select>
                          </div>

                          <div className="space-y-1.5 min-w-0">
                            <label htmlFor="signup-base-price" className={labelClass}>
                              Starting / Base Price (LKR){' '}
                              <span className="font-normal text-[#5C6355]">(Optional)</span>
                            </label>
                            <div className="relative">
                              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6355] text-xs font-mono font-semibold z-10">
                                Rs.
                              </div>
                              <input
                                id="signup-base-price"
                                type="number"
                                min="0"
                                value={signUpBasePrice || ''}
                                onChange={(e) => setSignUpBasePrice(Math.max(0, Number(e.target.value)))}
                                placeholder="0.00"
                                className="w-full min-h-[44px] pl-11 pr-3.5 py-2.5 glass-input text-sm placeholder-[#5C6355]/70 font-mono tabular-nums"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Service Area Radius */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="signup-service-radius" className={labelClass}>
                              Service Area Radius
                            </label>
                            <span className="font-mono text-xs font-bold text-[#C93B2B] tabular-nums">
                              {signUpServiceRadiusKm} km
                            </span>
                          </div>
                          <input
                            id="signup-service-radius"
                            type="range"
                            min="2"
                            max="100"
                            step="1"
                            value={signUpServiceRadiusKm}
                            onChange={(e) => setSignUpServiceRadiusKm(Number(e.target.value))}
                            className="w-full accent-[#F95C4B] cursor-pointer"
                          />
                          <div className="flex flex-wrap gap-2">
                            {[5, 10, 15, 25, 50].map(r => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setSignUpServiceRadiusKm(r)}
                                className={`min-h-[36px] px-3 py-1.5 text-xs font-mono font-semibold rounded-lg transition-colors cursor-pointer ${
                                  signUpServiceRadiusKm === r
                                    ? 'findora-btn-coral'
                                    : 'glass-btn-secondary'
                                }`}
                              >
                                {r} km
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Business Logo / Profile Picture Compact Panel */}
                        <div className="space-y-1.5">
                          <span className={labelClass}>
                            Business Logo or Profile Picture{' '}
                            <span className="font-normal text-[#5C6355]">(Optional)</span>
                          </span>
                          <div className="p-3.5 sm:p-4 glass-surface rounded-xl space-y-2.5">
                            {signUpProfileImageUrl ? (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <img
                                    src={signUpProfileImageUrl}
                                    alt="Provider Avatar Preview"
                                    referrerPolicy="no-referrer"
                                    className="w-12 h-12 object-cover rounded-xl shadow-sm shrink-0 bg-white/85"
                                  />
                                  <div className="min-w-0">
                                    <span className="font-semibold text-sm text-[#31372B] flex items-center gap-1.5">
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                      <span>Logo uploaded</span>
                                    </span>
                                    <p className="text-xs text-[#5C6355] truncate font-mono mt-0.5">
                                      {signUpProfileImageUrl}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer whitespace-nowrap">
                                    {isUploadingImage ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F95C4B]" />
                                        <span>Uploading...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Upload className="w-3.5 h-3.5 text-[#F95C4B]" />
                                        <span>Change</span>
                                      </>
                                    )}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      onChange={handleImageUpload}
                                      disabled={isUploadingImage}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => setSignUpProfileImageUrl('')}
                                    className="min-h-[40px] px-3 py-2 text-xs text-red-600 hover:bg-red-50 rounded-xl font-semibold cursor-pointer transition-colors"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-11 h-11 rounded-xl bg-[#FAF7EE]/75 shadow-sm text-[#F95C4B] flex items-center justify-center shrink-0">
                                    <Camera className="w-5 h-5" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#31372B]">
                                      Upload your brand logo or portrait
                                    </p>
                                    <p className="text-xs text-[#5C6355] mt-0.5">
                                      JPEG, PNG, or WebP · Max 10MB
                                    </p>
                                  </div>
                                </div>
                                <label className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer shrink-0 whitespace-nowrap">
                                  {isUploadingImage ? (
                                    <>
                                      <Loader2 className="w-4 h-4 animate-spin text-[#F95C4B]" />
                                      <span>Uploading...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Upload className="w-4 h-4 text-[#F95C4B]" />
                                      <span>Choose Image</span>
                                    </>
                                  )}
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleImageUpload}
                                    disabled={isUploadingImage}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            )}

                            {uploadImageError && (
                              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{uploadImageError}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Qualifications Summary */}
                        <div className="space-y-1.5">
                          <label htmlFor="signup-qualifications" className={labelClass}>
                            Qualifications Summary{' '}
                            <span className="font-normal text-[#5C6355]">(Optional)</span>
                          </label>
                          <textarea
                            id="signup-qualifications"
                            rows={2}
                            value={signUpQualifications}
                            onChange={(e) => setSignUpQualifications(e.target.value)}
                            placeholder="Degrees, certifications, memberships, or service guarantees..."
                            className="w-full px-3.5 py-2.5 glass-input text-sm placeholder-[#5C6355]/70"
                          />
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* ================================================== */}
                {/* SECTION 3: LOCATION                                */}
                {/* ================================================== */}
                {showLocationSection && (
                  <section className="pt-2 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-editorial text-base font-semibold text-[#31372B]">Location</h3>
                      <span className="text-xs text-[#5C6355]">
                        {isLocationRequired ? '* Required' : 'Optional'}
                      </span>
                    </div>

                    <div className="p-4 glass-surface rounded-2xl">
                      {signUpLatitude && signUpLongitude ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <span className="font-semibold text-sm text-[#31372B] flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-[#F95C4B] shrink-0" />
                              <span>
                                {selectedAccountType.accountType === 'customer'
                                  ? 'Delivery pin placed'
                                  : 'Location confirmed'}
                              </span>
                            </span>
                            <p className="text-xs text-[#31372B] break-words">
                              {signUpFormattedAddress ||
                                `Coords: ${signUpLatitude.toFixed(5)}, ${signUpLongitude.toFixed(5)}`}
                            </p>
                            <div className="text-xs text-[#5C6355] font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>Lat: {signUpLatitude.toFixed(4)}</span>
                              <span>Lng: {signUpLongitude.toFixed(4)}</span>
                              {isStoreAccount && signUpStoreCity && (
                                <span className="font-sans">City: {signUpStoreCity}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setIsPinModalOpen(true)}
                              className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer whitespace-nowrap"
                            >
                              Change Pin
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSignUpLatitude(undefined);
                                setSignUpLongitude(undefined);
                                setSignUpFormattedAddress('');
                                setSignUpPlaceId('');
                                if (isStoreAccount) {
                                  setSignUpStoreCity('');
                                  setStoreLocation(null);
                                }
                              }}
                              className="min-h-[40px] px-3 py-2 text-xs font-medium text-[#5C6355] hover:text-red-600 rounded-xl transition-colors cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#FAF7EE]/75 shadow-sm text-[#F95C4B] flex items-center justify-center shrink-0 mt-0.5">
                              <MapPin className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#31372B]">
                                {isStoreAccount
                                  ? 'Store operating physical location'
                                  : selectedAccountType.accountType === 'customer'
                                  ? 'Delivery location pin'
                                  : 'Base station / operating address'}
                                {isLocationRequired && <span className="text-red-600"> *</span>}
                              </p>
                              <p className="text-xs text-[#5C6355] mt-0.5 leading-relaxed">
                                {isStoreAccount
                                  ? 'Search your store address and place a pin on the map.'
                                  : selectedAccountType.accountType === 'customer'
                                  ? 'Pin your address to match nearby stores and calculate accurate delivery fees.'
                                  : 'Pin your base location to calculate customer distance and service reach.'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setIsPinModalOpen(true)}
                              className="min-h-[44px] px-4 py-2.5 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 flex-1 sm:flex-none whitespace-nowrap"
                            >
                              <MapPin className="w-4 h-4 shrink-0" />
                              <span>{isStoreAccount ? 'Choose on Map' : 'Pin on Map'}</span>
                            </button>
                            {selectedAccountType.accountType === 'customer' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSignUpLatitude(undefined);
                                  setSignUpLongitude(undefined);
                                  setSignUpFormattedAddress('');
                                  setSignUpPlaceId('');
                                }}
                                className="min-h-[44px] px-3 py-2 text-xs font-medium text-[#5C6355] hover:text-[#31372B] cursor-pointer whitespace-nowrap"
                              >
                                Skip for now
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* ================================================== */}
                {/* SECTION 4: SECURITY                                */}
                {/* ================================================== */}
                <section className="pt-2 space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-editorial text-base font-semibold text-[#31372B]">Security</h3>
                  </div>

                  {/* Password and Confirm Password */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <label htmlFor="signup-password" className={labelClass}>
                        Password (6+ chars) <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="signup-password"
                          type={showSignUpPassword ? 'text' : 'password'}
                          value={signUpPassword}
                          onChange={(e) => setSignUpPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          required
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 glass-input text-sm placeholder-[#5C6355]/70"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                          aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                          title={showSignUpPassword ? 'Hide password' : 'Show password'}
                          className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                        >
                          {showSignUpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <label htmlFor="signup-confirm-password" className={labelClass}>
                        Confirm Password <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="signup-confirm-password"
                        type={showSignUpPassword ? 'text' : 'password'}
                        value={signUpConfirmPassword}
                        onChange={(e) => setSignUpConfirmPassword(e.target.value)}
                        placeholder="Confirm password"
                        required
                        className={`w-full min-h-[44px] px-3.5 py-2.5 glass-input text-sm placeholder-[#5C6355]/70 ${
                          hasConfirmMismatch
                            ? 'bg-red-500/8 shadow-[0_0_0_2px_rgba(239,68,68,0.4)] focus:ring-red-500'
                            : ''
                        }`}
                      />
                      {hasConfirmMismatch && (
                        <p className="text-xs text-red-600 font-medium">
                          Passwords do not match.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Terms Checkbox */}
                  <label
                    htmlFor="signup-agree-terms"
                    className="flex items-start gap-3 cursor-pointer text-[#5C6355] py-1 min-h-[44px]"
                  >
                    <input
                      id="signup-agree-terms"
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded accent-[#F95C4B] shrink-0"
                    />
                    <span className="text-xs leading-relaxed">
                      I agree to Findora AI terms of service, role isolation, and email verification.
                    </span>
                  </label>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[48px] py-3 px-4 findora-btn-coral rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? (
                      <span>Creating account...</span>
                    ) : (
                      <>
                        <span>Create {signUpRole === 'admin' ? 'Business' : 'Customer'} Account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="text-center text-xs sm:text-sm text-[#5C6355] pt-1">
                    Already registered?{' '}
                    <button
                      type="button"
                      onClick={() => handleSwitchTab('sign_in')}
                      className="font-bold text-[#C93B2B] hover:underline cursor-pointer py-1"
                    >
                      Sign in here &rarr;
                    </button>
                  </div>
                </section>
              </form>
            );
          })()}

          {/* ========================================================== */}
          {/* TAB 3: REAL EMAIL OTP CODE ENTRY CONFIRMATION STEP */}
          {/* ========================================================== */}
          {activeTab === 'verify_otp' && (
            <div className="space-y-6 py-2 text-xs">
              <div className="text-center space-y-3">
                <div className="w-16 h-16 glass-surface text-[#F95C4B] rounded-2xl flex items-center justify-center mx-auto">
                  <KeyRound className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#C93B2B]">
                    {pendingVerificationRole === 'admin' ? 'Business Account' : 'Customer Account'}
                  </div>
                  <h3 className="font-editorial font-semibold text-xl text-[#31372B]">
                    {pendingVerificationRole === 'admin' ? 'Verify Business Account' : 'Enter Verification Code'}
                  </h3>
                  {pendingVerificationRole === 'admin' && pendingVerificationStoreName && (
                    <p className="text-xs font-semibold text-[#31372B]">
                      {pendingVerificationStoreName}
                    </p>
                  )}
                  <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                    {otpDeliveryStatus === 'unconfirmed_signin'
                      ? 'Confirm your unverified email address:'
                      : 'Check your email for a 6-digit verification code for:'}
                  </p>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-sm text-[#31372B] break-all glass-surface py-1 px-3 rounded-lg inline-block">
                      {pendingVerificationEmail || 'your email address'}
                    </span>
                    <button
                      type="button"
                      onClick={handleChangeEmail}
                      className="text-[11px] font-semibold text-[#C93B2B] hover:text-[#F95C4B] hover:underline cursor-pointer"
                    >
                      (Change email)
                    </button>
                  </div>
                </div>
              </div>

              {/* OTP Code Entry Form */}
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-center font-semibold text-xs text-[#5C6355]">
                    Enter 6-Digit Email Code
                  </label>
                  <div className="relative max-w-xs mx-auto">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
                        setOtpCode(val);
                      }}
                      placeholder="123456"
                      autoFocus
                      required
                      aria-label="6-digit verification code"
                      className="w-full text-center font-mono text-2xl tracking-[0.3em] font-bold py-3.5 glass-input placeholder:text-[#31372B]/25"
                    />
                  </div>
                </div>

                {/* Honest Provider Acceptance & Delivery Status Banner */}
                {otpDeliveryStatus === 'accepted' ? (
                  <div className="p-3 glass-surface text-[#31372B] rounded-xl text-xs flex items-start gap-2 animate-in fade-in">
                    <Info className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[#31372B]">Check your email</div>
                      <div className="text-[11px] text-[#5C6355]">
                        {otpDeliveryNotice || 'Supabase Auth accepted your verification request. Check your Inbox and Spam/Promotions folder. If the email does not arrive, inspect Supabase Auth logs and your configured SMTP provider delivery logs.'}
                      </div>
                    </div>
                  </div>
                ) : otpDeliveryStatus === 'unconfirmed_signin' ? (
                  <div className="p-3 glass-surface text-[#31372B] rounded-xl text-xs flex items-start gap-2 animate-in fade-in">
                    <Info className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-[#31372B]">Email Confirmation Required</div>
                      <div className="text-[11px] text-[#5C6355]">
                        Enter the 6-digit code from your previous signup email, or click &quot;Resend Code&quot; below to request a new code.
                      </div>
                    </div>
                  </div>
                ) : (otpDeliveryStatus === 'failed' || otpDeliveryStatus === 'provider_error' || otpDeliveryStatus === 'rate_limited' || otpDeliveryStatus === 'network_error') ? (
                  <div className="p-3 bg-rose-500/12 backdrop-blur-md text-rose-900 rounded-xl text-xs flex items-start gap-2 shadow-[0_8px_20px_-10px_rgba(225,29,72,0.22)] animate-in fade-in">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-rose-950">Verification Email Not Sent</div>
                      <div className="text-[11px] text-rose-800">
                        {otpDeliveryNotice || 'The authentication mail provider could not complete the send request. Check Supabase Auth logs and your email provider logs before retrying.'}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Resend success notice */}
                {resendSuccessNotice && (
                  <div className="p-3 bg-emerald-500/12 backdrop-blur-md text-emerald-900 rounded-xl text-xs flex items-start gap-2 shadow-[0_8px_20px_-10px_rgba(16,185,129,0.22)] animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{resendSuccessNotice}</span>
                  </div>
                )}

                {/* Submit Verification Button */}
                <button
                  type="submit"
                  disabled={isVerifyingOtp || !otpCode.trim()}
                  className="w-full min-h-[44px] py-3 findora-btn-coral rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isVerifyingOtp ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying code...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Verify Code &amp; Activate Account</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Resend Code Button with provider window countdown */}
              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  disabled={isResending || resendCooldown > 0}
                  onClick={() => handleResendCode(pendingVerificationEmail)}
                  className="w-full min-h-[40px] py-2.5 px-4 glass-btn-secondary rounded-xl font-semibold text-[#31372B] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed text-xs"
                >
                  {isResending ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-[#F95C4B]" />
                      <span>Sending new code...</span>
                    </>
                  ) : resendCooldown > 0 ? (
                    <>
                      <Clock className="w-4 h-4 text-[#5C6355]" />
                      <span className="tabular-nums">Resend Code in {resendCooldown}s</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4 text-[#F95C4B]" />
                      <span>Resend Code</span>
                    </>
                  )}
                </button>
              </div>

              {/* Secondary Navigation Actions */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <button
                  type="button"
                  onClick={handleChangeEmail}
                  className="text-xs text-[#5C6355] hover:text-[#31372B] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change email address</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSignInEmail(pendingVerificationEmail);
                    try {
                      sessionStorage.removeItem('findora_pending_verification_email');
                    } catch (e) {}
                    handleSwitchTab('sign_in');
                  }}
                  className="text-xs font-bold text-[#C93B2B] hover:underline cursor-pointer"
                >
                  Return to Sign In &rarr;
                </button>
              </div>

              {/* Troubleshooting note */}
              <div className="p-3 glass-surface rounded-xl text-[11px] text-[#5C6355] space-y-1">
                <div className="font-semibold text-[#31372B] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#F95C4B]" />
                  <span>Troubleshooting</span>
                </div>
                <p className="leading-relaxed">
                  Check your Spam or Promotions folder if you don&apos;t see the code within a minute.
                </p>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 4: PASSWORD RECOVERY */}
          {/* ========================================================== */}
          {activeTab === 'recovery' && (
            <div className="space-y-5 text-xs">
              <div>
                <h3 className="font-editorial font-semibold text-[#31372B] text-base flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#F95C4B]" />
                  <span>Password Recovery</span>
                </h3>
                <p className="text-[#5C6355] text-xs mt-0.5">
                  Reset your password via a verification link sent to your email.
                </p>
              </div>

              {recoveryStep === 'request' && (
                <form onSubmit={handleRecoveryRequestEmail} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-[#31372B]">Account Email Address</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#5C6355] z-10">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        placeholder="e.g. you@example.com"
                        required
                        className="w-full min-h-[44px] pl-9 pr-3 py-2.5 glass-input text-xs"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[44px] py-2.5 findora-btn-coral rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? (
                      <span>Sending reset email...</span>
                    ) : (
                      <>
                        <span>Send Password Reset Email</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => handleSwitchTab('sign_in')}
                      className="text-xs text-[#5C6355] hover:text-[#31372B] hover:underline cursor-pointer"
                    >
                      &larr; Return to Sign In
                    </button>
                  </div>
                </form>
              )}

              {recoveryStep === 'email_sent' && (
                <div className="space-y-4 py-2">
                  <div className="p-4 glass-surface rounded-xl space-y-2">
                    <div className="flex items-center gap-2 font-bold text-[#31372B]">
                      <Mail className="w-4 h-4 text-[#F95C4B]" />
                      <span>Check Your Inbox</span>
                    </div>
                    <p className="text-xs text-[#5C6355] leading-relaxed">
                      A password recovery link has been sent to <strong className="text-[#31372B]">{recoveryEmail}</strong>. Click the link in the email to securely reset your password.
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRecoveryStep('request')}
                      className="flex-1 min-h-[40px] py-2 px-3 glass-btn-secondary rounded-xl font-semibold text-[#31372B] cursor-pointer"
                    >
                      Use Different Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecoveryStep('set_new_password')}
                      className="flex-1 min-h-[40px] py-2 px-3 findora-btn-coral rounded-xl font-bold cursor-pointer"
                    >
                      Enter New Password &rarr;
                    </button>
                  </div>
                </div>
              )}

              {recoveryStep === 'set_new_password' && (
                <form onSubmit={handleRecoverySubmitNewPassword} className="space-y-4">
                  <div className="p-3 glass-surface rounded-xl space-y-1">
                    <span className="text-[11px] font-bold text-[#31372B] block">
                      Verified Session Active
                    </span>
                    <span className="text-[11px] text-[#5C6355] block">
                      Enter your new password below.
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="block font-semibold text-[#31372B]">New Password (6+ chars) *</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new secure password"
                        required
                        className="w-full min-h-[44px] px-3 py-2.5 glass-input text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                        title={showNewPassword ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block font-semibold text-[#31372B]">Confirm New Password *</label>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Confirm new password"
                      required
                      className="w-full min-h-[44px] px-3 py-2.5 glass-input text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[44px] py-2.5 findora-btn-coral rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? (
                      <span>Updating password...</span>
                    ) : (
                      <>
                        <span>Update Password</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => setRecoveryStep('request')}
                      className="text-xs text-[#5C6355] hover:text-[#31372B] hover:underline cursor-pointer"
                    >
                      &larr; Re-enter email address
                    </button>
                  </div>
                </form>
              )}

              {recoveryStep === 'success' && (
                <div className="text-center space-y-4 py-4">
                  <div className="w-12 h-12 bg-emerald-500/12 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-[0_8px_20px_-8px_rgba(16,185,129,0.28)]">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-editorial font-semibold text-base text-[#31372B]">Password Successfully Changed</h4>
                    <p className="text-xs text-[#5C6355] mt-1">
                      You can now sign in with your new password.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleSwitchTab('sign_in');
                      setRecoveryStep('request');
                    }}
                    className="min-h-[42px] px-6 py-2.5 findora-btn-coral rounded-xl font-bold cursor-pointer"
                  >
                    Sign In with New Password &rarr;
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Guest fallback action */}
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="text-xs font-semibold text-[#C93B2B] hover:text-[#F95C4B] hover:underline transition-colors cursor-pointer"
          >
            Just exploring? Continue browsing as a guest &rarr;
          </button>
        </div>

        {/* Security Notice */}
        <div className="mt-4 text-center text-[#5C6355] text-[11px]">
          <p className="flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>Role-isolated access · Verified stores &amp; services</span>
          </p>
        </div>
      </div>

      {/* Google Map Pin Picker Modal */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in">
          <div className="findora-glass-elevated rounded-3xl max-w-2xl w-full p-4 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto text-[#31372B]">
            <div className="flex items-center justify-between pb-1">
              <h3 className="font-editorial font-semibold text-base text-[#31372B] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#F95C4B]" />
                <span>{signUpRole === 'admin' ? 'Pin Physical Store Location' : 'Pin Delivery Address'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="text-[#5C6355] hover:text-[#31372B] glass-btn-secondary p-1.5 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <GoogleMapPinPicker
              initialLat={signUpLatitude}
              initialLng={signUpLongitude}
              initialAddress={signUpFormattedAddress || (signUpRole === 'admin' ? '' : `${location.city}, ${location.country}`)}
              initialHasSelection={Number.isFinite(signUpLatitude) && Number.isFinite(signUpLongitude)}
              title={signUpRole === 'admin' ? 'Physical Store Location' : 'Delivery Address'}
              description="Search for your street or building, or click/drag the pin on the map."
              confirmButtonText="Confirm Location Pin"
              onConfirm={(coords) => {
                setSignUpLatitude(coords.lat);
                setSignUpLongitude(coords.lng);
                if (coords.formattedAddress) setSignUpFormattedAddress(coords.formattedAddress);
                if (coords.placeId) setSignUpPlaceId(coords.placeId);
                setSignUpStoreCity(coords.city || coords.district || '');
                setStoreLocation({
                  country: coords.country || 'Sri Lanka',
                  countryCode: 'LK',
                  province: coords.province || '',
                  district: coords.district || '',
                  dsDivision: coords.dsDivision || '',
                  gnDivision: coords.gnDivision || '',
                  city: coords.city || '',
                  postalCode: coords.postalCode || '',
                  currency: 'LKR',
                  provinceId: '',
                  districtId: '',
                  dsDivisionId: '',
                  gnDivisionId: '',
                  locationId: coords.placeId || `pin:${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`,
                  isVerifiedPostal: Boolean(coords.postalCode),
                  isManualEntry: false
                });
                setIsPinModalOpen(false);
              }}
              onCancel={() => setIsPinModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Suggest Category Modal */}
      <SuggestCategoryModal
        isOpen={isSuggestCategoryOpen}
        onClose={() => setIsSuggestCategoryOpen(false)}
        currentUserEmail={signUpEmail}
      />
    </div>
  );
};
