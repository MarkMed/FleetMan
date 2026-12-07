import { useState, useCallback, useEffect, useReducer } from 'react';
import { useForm, UseFormReturn } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../store/AuthProvider';
import { modal } from '../../helpers/modal';
import type { WizardStep } from '../../components/forms/wizard/types';
import type { CompleteRegistrationData } from '../../types/registration.types';
import type { RegisterRequest } from '@contracts';
import { UserType } from '@contracts';
import {
  CredentialsStep,
  UserTypeStep,
  ProfessionalInfoStep,
  ProfileCompletionStep,
  PreferencesStep,
  ConfirmationStep
} from '../../screens/auth/FullRegistration/steps';

export interface FullRegistrationViewModel {
  // Form state
  form: UseFormReturn<CompleteRegistrationData>;
  
  // Wizard state
  wizardSteps: WizardStep<CompleteRegistrationData>[];
  forceUpdate: () => void;
  
  // UI State
  isLoading: boolean;
  error: string | null;
  
  // Actions
  handleWizardSubmit: (data: CompleteRegistrationData) => Promise<void>;
  handleCancel: () => void;
  reset: () => void;
}

/**
 * ViewModel para el registro completo de usuarios siguiendo patrón MVVM
 * Sprint #14 Task 2.1b
 *
 * RESPONSABILIDADES:
 * - Gestionar estado del wizard multi-step con RHF integration
 * - Validar datos por step usando validaciones inline
 * - Orquestar registro de usuario con AuthProvider
 * - Manejar UI state (loading, errors)
 * - Transformar datos entre UI format y domain format
 * - Aplicar preferencias de usuario tras registro exitoso
 *
 * FEATURES IMPLEMENTADAS:
 * • React Hook Form con validación inline
 * • Wizard configuration con steps y validaciones
 * • Manejo de errores granular
 * • Sincronización perfecta wizard <-> RHF
 * • Validaciones condicionales (PROVIDER requiere companyName)
 * • Steps opcionales (profileCompletion, preferences)
 * • Auto-login tras registro exitoso
 * 
 * FLUJO DE SUBMIT:
 * 1. Validar datos del formulario
 * 2. Mapear datos del wizard a RegisterRequest
 * 3. Llamar al registro con AuthProvider
 * 4. Aplicar preferencias de usuario (idioma)
 * 5. Redirección automática a dashboard (manejada por AuthProvider)
 */
export function useFullRegistrationViewModel(): FullRegistrationViewModel {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { register, isLoading: authLoading, error: authError, clearError } = useAuth();

  // React Hook Form setup
  const form = useForm<CompleteRegistrationData>({
    mode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
      type: 'CLIENT',
      professionalInfo: {
        companyName: '',
        phone: '',
        address: ''
      },
      profileCompletion: {
        bio: '',
        tags: []
      },
      preferences: {
        language: (i18n.language as 'es' | 'en') || 'es',
        notifications: {
          email: true,
          maintenanceAlerts: true
        }
      }
    }
  });

  // UI State
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clear any stale global auth error on mount and unmount
  useEffect(() => {
    clearError();
    setError(null);
    return () => {
      clearError();
    };
  }, [clearError]);

  // Force re-render when form state changes to make validation reactive
  const [, forceUpdateReducer] = useReducer(x => x + 1, 0);
  const forceUpdate = useCallback(() => forceUpdateReducer(), []);

  // Subscribe to form state changes for wizard reactivity
  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      // If user switches back from PROVIDER to CLIENT, clear any stale companyName error
      // (ProfessionalInfoStep is unmounted while on UserTypeStep)
      if (name === 'type' && value.type === 'CLIENT') {
        form.clearErrors('professionalInfo.companyName');
      }
      // If user edits password after confirmPassword was already entered, re-validate match
      if (name === 'password' && value.confirmPassword) {
        void form.trigger('confirmPassword');
      }
      forceUpdateReducer(); // Force wizard to re-evaluate isValid functions
      if (error) setError(null);
      if (authError) clearError();
    });
    return () => subscription.unsubscribe();
  }, [form, error, authError, clearError]);

  const isCredentialsStepValid = () => {
    const { email, password, confirmPassword } = form.getValues();
    const errors = form.formState.errors;

    if (!email?.trim() || !password || !confirmPassword) return false;
    if (!/\S+@\S+\.\S+/.test(email.trim())) return false;
    if (password.length < 8 || !/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) return false;
    if (password !== confirmPassword) return false;
    if (errors.email || errors.password || errors.confirmPassword) return false;

    return true;
  };

  const isUserTypeStepValid = () => {
    const { type } = form.getValues();
    const errors = form.formState.errors;

    if (!type) return false;
    if (errors.type) return false;

    return true;
  };

  const isProfessionalInfoStepValid = () => {
    const { type, professionalInfo } = form.getValues();
    const errors = form.formState.errors;
    const companyName = professionalInfo?.companyName?.trim() || '';

    // If PROVIDER, companyName is required (min 2 non-whitespace chars)
    if (type === 'PROVIDER' && companyName.length < 2) return false;

    // Validate phone format if provided
    if (professionalInfo?.phone && !/^[\d\s\-\+\(\)]+$/.test(professionalInfo.phone)) {
      return false;
    }

    // Check no validation errors in professional info fields
    if (errors.professionalInfo && Object.keys(errors.professionalInfo).length > 0) {
      return false;
    }

    return true;
  };

  const isProfileCompletionStepValid = () => {
    const errors = form.formState.errors;
    return !(errors.profileCompletion && Object.keys(errors.profileCompletion).length > 0);
  };

  const isPreferencesStepValid = () => {
    const errors = form.formState.errors;
    return !(errors.preferences && Object.keys(errors.preferences).length > 0);
  };

  const areAllRegistrationStepsValid = () =>
    isCredentialsStepValid() &&
    isUserTypeStepValid() &&
    isProfessionalInfoStepValid() &&
    isProfileCompletionStepValid() &&
    isPreferencesStepValid();

  // Configuración de los steps del wizard
  const wizardSteps: WizardStep<CompleteRegistrationData>[] = [
    {
      title: t('auth.register.wizard.credentials.title'),
      description: t('auth.register.wizard.credentials.description'),
      component: CredentialsStep,
      isValid: isCredentialsStepValid
    },
    {
      title: t('auth.register.wizard.userType.title'),
      description: t('auth.register.wizard.userType.description'),
      component: UserTypeStep,
      isValid: isUserTypeStepValid
    },
    {
      title: t('auth.register.wizard.professionalInfo.title'),
      description: t('auth.register.wizard.professionalInfo.description'),
      component: ProfessionalInfoStep,
      isValid: isProfessionalInfoStepValid
    },
    {
      title: t('auth.register.wizard.profileCompletion.title'),
      description: t('auth.register.wizard.profileCompletion.description'),
      component: ProfileCompletionStep,
      optional: true,
      isValid: isProfileCompletionStepValid
    },
    {
      title: t('auth.register.wizard.preferences.title'),
      description: t('auth.register.wizard.preferences.description'),
      component: PreferencesStep,
      optional: true,
      isValid: isPreferencesStepValid
    },
    {
      title: t('auth.register.wizard.confirmation.title'),
      description: t('auth.register.wizard.confirmation.description'),
      component: ConfirmationStep,
      isValid: () => {
        // Final step - all previous steps and form errors must be valid
        return (
          Object.keys(form.formState.errors).length === 0 &&
          areAllRegistrationStepsValid()
        );
      }
    }
  ];

  /**
   * Handle wizard submit - main business logic
   * 
   * Flow:
   * 1. Validate form data
   * 2. Map wizard data to RegisterRequest
   * 3. Call registration with AuthProvider
   * 4. Apply user preferences (language)
   * 5. User redirected to dashboard by AuthProvider
   */
  const handleWizardSubmit = useCallback(async (data: CompleteRegistrationData): Promise<void> => {
    setIsLoading(true);
    setError(null);
    
    try {
      // Use form.getValues() as single source of truth
      const currentFormData = form.getValues();
      
      // Trigger validation (defense-in-depth for both mounted and unmounted step fields)
      const isValid = await form.trigger();
      const companyName = currentFormData.professionalInfo?.companyName?.trim() || '';
      if (currentFormData.type === 'PROVIDER' && companyName.length < 2) {
        form.setError('professionalInfo.companyName', {
          type: 'manual',
          message: t('auth.register.error.companyNameRequired'),
        });
        throw new Error(t('auth.register.error.companyNameRequired'));
      }
      if (!isValid || !areAllRegistrationStepsValid()) {
        throw new Error(t('auth.register.error.invalidData'));
      }

      // Map wizard data to RegisterRequest format
      const registerRequest: RegisterRequest = {
        email: currentFormData.email,
        password: currentFormData.password,
        type: currentFormData.type as UserType,
        profile: {
          ...(currentFormData.professionalInfo?.companyName && { 
            companyName: currentFormData.professionalInfo.companyName 
          }),
          ...(currentFormData.professionalInfo?.phone && { 
            phone: currentFormData.professionalInfo.phone 
          }),
          ...(currentFormData.professionalInfo?.address && { 
            address: currentFormData.professionalInfo.address 
          }),
          ...(currentFormData.profileCompletion?.bio && { 
            bio: currentFormData.profileCompletion.bio 
          }),
          ...(currentFormData.profileCompletion?.tags && 
            currentFormData.profileCompletion.tags.length > 0 && { 
              tags: currentFormData.profileCompletion.tags 
            }),
          // Sprint #14 Task 2.1b: Email notification preferences from wizard
          // Null-safe: if undefined, backend will use default (true)
          ...(currentFormData.preferences?.notifications?.email !== undefined && {
            emailNotifications: currentFormData.preferences.notifications.email
          })
        }
      };

      // Call registration
      await register(registerRequest);

      // Apply user preferences after successful registration
      if (currentFormData.preferences?.language) {
        i18n.changeLanguage(currentFormData.preferences.language);
      }

      // User will be redirected to dashboard by AuthProvider
      
    } catch (error) {
      console.error('❌ Full registration failed:', error);
      
      // Determine error message
      
      const rawMessage = error instanceof Error 
        ? error.message 
        : 'auth.register.error.unknown';
      const errorMessage = t(rawMessage, { defaultValue: rawMessage });
      setError(errorMessage);

      modal.error({
        title: t('auth.register.error.title'),
        description: errorMessage,
        dismissText: t('common.close', { defaultValue: 'Cerrar' }),
      });
      
      throw error; // Re-throw to be handled by wizard
    } finally {
      setIsLoading(false);
    }
  }, [form, register, i18n, t]);

  /**
   * Handle cancel action
   */
  const handleCancel = useCallback(() => {
    form.reset();
    setError(null);
    navigate('/auth/login');
  }, [form, navigate]);

  /**
   * Reset all state
   */
  const reset = useCallback(() => {
    form.reset();
    setError(null);
    setIsLoading(false);
  }, [form]);

  const displayError = error ?? (authError ? t(authError, { defaultValue: authError }) : null);

  return {
    // Form state
    form,
    
    // Wizard state
    wizardSteps,
    forceUpdate,
    
    // UI State
    isLoading: isLoading || authLoading,
    error: displayError,
    
    // Actions
    handleWizardSubmit,
    handleCancel,
    reset,
  };
}
