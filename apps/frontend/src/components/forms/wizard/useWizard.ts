import { useCallback, useState, useEffect } from "react";
import { UseWizardReturn, WizardProps, WizardState, WizardStep } from "./types";

/**
 * Custom hook para manejar la lógica del wizard
 */
export function useWizard<T = any>({
  steps,
  initialData = {},
  onSubmit,
  onStepChange,
  isSubmitting = false,
}: Pick<
  WizardProps<T>,
  "steps" | "initialData" | "onSubmit" | "onStepChange" | "isSubmitting"
>): UseWizardReturn<T> {
  // Estado interno del wizard
  const [state, setState] = useState<WizardState<T>>({
    currentStep: 0,
    data: initialData,
    errors: {},
    isValid: false,
    visitedSteps: new Set([0]),
  });

  // Configuración del step actual
  const currentStepConfig = steps[state.currentStep];

  // Flags de navegación
  const isFirstStep = state.currentStep === 0;
  const isLastStep = state.currentStep === steps.length - 1;

  // Cálculo de progreso
  const progress = ((state.currentStep + 1) / steps.length) * 100;

  /**
   * Evalúa de forma síncrona si un step específico es válido con los datos actuales
   */
  const evaluateStepValidity = useCallback(
    (step: WizardStep<T>, data: Partial<T>): boolean => {
      if (step.isValid && typeof step.isValid === "function") {
        try {
          return Boolean(step.isValid(data));
        } catch (error) {
          console.error("Error in isValid function:", error);
          return false;
        }
      }

      if (step.validation) {
        try {
          return step.validation.safeParse(data).success;
        } catch (error) {
          console.error("Error validating step with schema:", error);
          return false;
        }
      }

      return true;
    },
    []
  );

  // Evaluar validez de todos los pasos para controlar la navegación hacia adelante
  const currentData = initialData ?? state.data;
  const stepValidities = steps.map((step) =>
    evaluateStepValidity(step, currentData)
  );
  const firstInvalidIndex = stepValidities.findIndex((valid) => !valid);
  const firstInvalidStep =
    firstInvalidIndex === -1 ? steps.length : firstInvalidIndex;

  /**
   * Validar el step actual usando la función isValid del step
   */
  const validateCurrentStep = useCallback(async (): Promise<boolean> => {
    const { isValid, validation } = currentStepConfig;

    // PRIORIDAD 1: Usar función isValid si existe (nuestro caso)
    if (isValid && typeof isValid === "function") {
      try {
        const result = isValid();
        const isStepValid = typeof result === "boolean" ? result : await result;
        setState((prev) => ({ ...prev, errors: {}, isValid: isStepValid }));
        return isStepValid;
      } catch (error) {
        console.error("Error in isValid function:", error);
        setState((prev) => ({
          ...prev,
          errors: { general: "Error de validación" },
          isValid: false,
        }));
        return false;
      }
    }

    // PRIORIDAD 2: Usar schema Zod si existe (fallback)
    if (validation) {
      try {
        // Validar solo los campos relevantes para este step
        const result = validation.safeParse(state.data);

        if (result.success) {
          setState((prev) => ({ ...prev, errors: {}, isValid: true }));
          return true;
        } else {
          // Convertir errores de Zod a formato plano
          const errors: Record<string, string> = {};
          result.error.errors.forEach((error) => {
            const path = error.path.join(".");
            errors[path] = error.message;
          });

          setState((prev) => ({ ...prev, errors, isValid: false }));
          return false;
        }
      } catch (error) {
        console.error("Error validating step with schema:", error);
        setState((prev) => ({
          ...prev,
          errors: { general: "Error de validación" },
          isValid: false,
        }));
        return false;
      }
    }

    // Si no hay validación definida, considerar válido
    setState((prev) => ({ ...prev, errors: {}, isValid: true }));
    return true;
  }, [currentStepConfig, state.data]);

  /**
   * Ir al siguiente step
   */
  const nextStep = useCallback(async () => {
    // Validar step actual antes de avanzar
    const isValid = await validateCurrentStep();
    if (!isValid) {
      return;
    }

    // Avanzar al siguiente step si no es el último
    if (!isLastStep) {
      setState((prev) => {
        const nextStepIndex = prev.currentStep + 1;
        const newVisitedSteps = new Set(prev.visitedSteps);
        newVisitedSteps.add(nextStepIndex);

        // Notificar cambio de step (datos vienen de externa source como RHF)
        onStepChange?.(nextStepIndex, prev.data);

        return {
          ...prev,
          currentStep: nextStepIndex,
          visitedSteps: newVisitedSteps,
          errors: {}, // Limpiar errores al cambiar de step
          isValid: false, // Resetear validación para el nuevo step
        };
      });
    }
  }, [validateCurrentStep, isLastStep, onStepChange]);

  /**
   * Ir al step anterior
   */
  const previousStep = useCallback(() => {
    if (!isFirstStep) {
      setState((prev) => {
        const prevStepIndex = prev.currentStep - 1;

        // Notificar cambio de step
        onStepChange?.(prevStepIndex, prev.data);

        return {
          ...prev,
          currentStep: prevStepIndex,
          errors: {}, // Limpiar errores al cambiar de step
          isValid: false, // Resetear validación para el nuevo step
        };
      });
    }
  }, [isFirstStep, onStepChange]);

  /**
   * Determina si el usuario puede saltar directamente a un step específico.
   * - Retroceder a cualquier paso visitado siempre está permitido.
   * - Avanzar solo está permitido si el paso es alcanzable por historial
   *   y todos los pasos previos al destino son válidos (no se puede saltar un paso inválido).
   */
  const canGoToStep = useCallback(
    (stepIndex: number): boolean => {
      if (stepIndex < 0 || stepIndex >= steps.length) return false;
      if (stepIndex === state.currentStep) return false;

      if (stepIndex < state.currentStep) {
        return state.visitedSteps.has(stepIndex);
      }

      const isReachableByHistory =
        state.visitedSteps.has(stepIndex) ||
        stepIndex === state.currentStep + 1;
      return isReachableByHistory && stepIndex <= firstInvalidStep;
    },
    [steps.length, state.currentStep, state.visitedSteps, firstInvalidStep]
  );

  /**
   * Ir a un step específico
   */
  const goToStep = useCallback(
    (stepIndex: number) => {
      if (!canGoToStep(stepIndex)) {
        return;
      }

      setState((prev) => {
        const newVisitedSteps = new Set(prev.visitedSteps);
        newVisitedSteps.add(stepIndex);

        // Notificar cambio de step
        onStepChange?.(stepIndex, prev.data);

        return {
          ...prev,
          currentStep: stepIndex,
          visitedSteps: newVisitedSteps,
          errors: {},
          isValid: false,
        };
      });
    },
    [canGoToStep, onStepChange]
  );

  /**
   * Enviar el formulario completo
   */
  const submitWizard = useCallback(async () => {
    // Validar step actual y verificar que todos los pasos previos sigan siendo válidos
    const isValid = await validateCurrentStep();
    if (!isValid || firstInvalidStep < steps.length) {
      return;
    }

    try {
      await onSubmit(state.data as T);
    } catch (error) {
      console.error("Error submitting wizard:", error);
      // Podrías agregar manejo de errores aquí
    }
  }, [validateCurrentStep, firstInvalidStep, steps.length, onSubmit, state.data]);

  /**
   * Reiniciar el wizard
   */
  const reset = useCallback(() => {
    setState({
      currentStep: 0,
      data: initialData,
      errors: {},
      isValid: false,
      visitedSteps: new Set([0]),
    });
  }, [initialData]);

  // Re-validar cuando cambien los datos o el step actual
  useEffect(() => {
    validateCurrentStep();
  }, [validateCurrentStep]);

  // 🔥 FIX: Sincronizar wizard data con datos externos (ej: RHF)
  useEffect(() => {
    setState(prev => ({
      ...prev,
      data: initialData
    }));
  }, [initialData]);

  const effectiveIsValid = isLastStep
    ? state.isValid && firstInvalidStep >= state.currentStep
    : state.isValid && (stepValidities[state.currentStep] ?? true);

  return {
    // Estado
    ...state,
    isValid: effectiveIsValid,

    // Configuración actual
    currentStepConfig,
    stepValidities,
    firstInvalidStep,
    canGoToStep,

    // Flags
    isFirstStep,
    isLastStep,
    progress,

    // Acciones
    nextStep,
    previousStep,
    goToStep,
    validateCurrentStep,
    submitWizard,
    reset,
  };
}
