import React from 'react';
import { cn } from '../../../utils/cn';

interface WizardProgressProps {
  /** Número total de steps */
  totalSteps: number;
  /** Step actual (0-based) */
  currentStep: number;
  /** Steps que han sido visitados */
  visitedSteps: Set<number>;
  /** Validez actual de cada step */
  stepValidities?: boolean[];
  /** Índice del primer step inválido (o totalSteps si todos son válidos) */
  firstInvalidStep?: number;
  /** Determina si se puede navegar al step indicado */
  canGoToStep?: (stepIndex: number) => boolean;
  /** Array con títulos de los steps */
  stepTitles?: string[];
  /** Permitir hacer clic en steps visitados */
  allowStepClick?: boolean;
  /** Callback cuando se hace clic en un step */
  onStepClick?: (stepIndex: number) => void;
  /** Clase CSS adicional */
  className?: string;
}

export const WizardProgress: React.FC<WizardProgressProps> = ({
  totalSteps,
  currentStep,
  visitedSteps,
  stepValidities,
  firstInvalidStep,
  canGoToStep,
  stepTitles = [],
  allowStepClick = false,
  onStepClick,
  className,
}) => {
  const steps = Array.from({ length: totalSteps }, (_, index) => index);

  const isStepClickable = (stepIndex: number) => {
    if (!allowStepClick || !visitedSteps.has(stepIndex) || stepIndex === currentStep) {
      return false;
    }
    if (canGoToStep) {
      return canGoToStep(stepIndex);
    }
    if (firstInvalidStep !== undefined && stepIndex > currentStep) {
      return stepIndex <= firstInvalidStep;
    }
    return true;
  };

  const getStepStatus = (stepIndex: number) => {
    if (stepIndex === currentStep) return 'current';
    const isVisited = visitedSteps.has(stepIndex);
    const isStepValid = stepValidities ? stepValidities[stepIndex] !== false : true;
    const isLockedByEarlierInvalid =
      firstInvalidStep !== undefined && stepIndex > firstInvalidStep;

    if (isVisited && !isStepValid && !isLockedByEarlierInvalid) return 'invalid';
    if (isVisited && isLockedByEarlierInvalid) return 'locked';
    if (isVisited && stepIndex < currentStep) return 'completed';
    if (isVisited) return 'visited';
    return 'pending';
  };

  const getStepClasses = (stepIndex: number) => {
    const status = getStepStatus(stepIndex);
    const isClickable = isStepClickable(stepIndex);
    // Theme-driven color mapping
    return cn(
      'flex items-center justify-center w-8 h-8 rounded-full border-2 text-sm font-medium transition-all duration-200',
      {
        // Current step
        'bg-primary border-primary text-primary-foreground shadow-md': status === 'current',
        // Completed step
        'bg-success border-success text-success-foreground': status === 'completed',
        // Invalid visited step (needs attention)
        'bg-destructive/15 border-destructive text-destructive font-bold': status === 'invalid',
        // Visited step (reachable forward)
        'bg-slate-300/15 border-slate-300/55 text-accent-foreground': status === 'visited',
        // Locked visited step (blocked by an earlier invalid step)
        'bg-gray-600/20 dark:bg-gray-600/60 border-muted text-muted-foreground opacity-50': status === 'locked',
        // Pending step
        'bg-gray-600/25 dark:bg-gray-600/85 border-muted text-muted-foreground': status === 'pending',
        // Clickable
        'cursor-pointer hover:scale-105 hover:shadow-md': isClickable,
        'cursor-not-allowed': !isClickable && status === 'locked',
        'cursor-default': !isClickable && status !== 'locked',
      }
    );
  };

  const getConnectorClasses = (stepIndex: number) => {
    const isCompleted =
      visitedSteps.has(stepIndex) &&
      stepIndex < currentStep &&
      (firstInvalidStep === undefined || stepIndex < firstInvalidStep);
    return cn(
      'flex-1 h-1 mx-2 rounded transition-all duration-300',
      {
        'bg-success': isCompleted,
        'bg-gray-600/25 dark:bg-gray-600/85': !isCompleted,
      }
    );
  };

  const handleStepClick = (stepIndex: number) => {
    if (isStepClickable(stepIndex) && onStepClick) {
      onStepClick(stepIndex);
    }
  };

  return (
    <div className={cn('w-full', className)}>
      {/* Progress Bar: solo indicadores visuales, sin nombres de pasos */}
      <div className="flex items-center justify-between">
        {steps.map((stepIndex) => {
          const clickable = isStepClickable(stepIndex);
          const status = getStepStatus(stepIndex);
          return (
            <React.Fragment key={stepIndex}>
              {/* Step Circle */}
              <div
                className={getStepClasses(stepIndex)}
                onClick={() => handleStepClick(stepIndex)}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-disabled={!clickable && status === 'locked' ? true : undefined}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && clickable) {
                    e.preventDefault();
                    handleStepClick(stepIndex);
                  }
                }}
              >
                {status === 'completed' ? (
                  // Checkmark for completed steps
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                ) : (
                  // Step number
                  <span>{stepIndex + 1}</span>
                )}
              </div>

              {/* Connector Line (except for last step) */}
              {stepIndex < totalSteps - 1 && (
                <div className={getConnectorClasses(stepIndex)} />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Eliminado: nombres de los pasos para evitar ruido visual y problemas de alineación. */}
      {/* Si se requiere mostrar nombres de pasos en el futuro, considerar un diseño responsive tipo tooltip o modal. */}

      {/* Progress Text */}
      {/* <div className="text-center mt-2">
        <span className="text-sm text-muted-foreground">
          Paso {currentStep + 1} de {totalSteps}
        </span>
      </div> */}
    </div>
  );
};