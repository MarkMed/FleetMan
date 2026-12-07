import React from "react";
import { useTranslation } from "react-i18next";
import { useWizard } from "./useWizard";
import { WizardProgress } from "./WizardProgress";
import { WizardControls } from "./WizardControls";
import { WizardProps } from "./types";
import {
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
} from "../../ui";
import { cn } from "../../../utils/cn";

const blurredBackdropStyle =
  "bg-gray-100/70 dark:bg-gray-900/20 backdrop-blur-[3px] z-10";
/**
 * Componente Wizard principal para formularios multi-step
 */
export function Wizard<T = any>({
  steps,
  initialData,
  onSubmit,
  onStepChange,
  isSubmitting = false,
  onCancel,
  timerLabel,
  className,
  showProgress = true,
}: WizardProps<T>) {
  const { t } = useTranslation();

  const wizard = useWizard({
    steps,
    initialData,
    onSubmit,
    onStepChange,
    isSubmitting,
  });

  const {
    currentStepConfig,
    currentStep,
    data,
    errors,
    isValid,
    visitedSteps,
    stepValidities,
    firstInvalidStep,
    canGoToStep,
    isFirstStep,
    isLastStep,
    nextStep,
    previousStep,
    goToStep,
    submitWizard,
  } = wizard;

  // Preparar props para el step actual
  const stepProps = {
    data,
    errors,
    isValid,
    isSubmitting,
    onNext: nextStep,
    onBack: previousStep,
  };

  return (
    <div className={cn("w-full max-w-4xl mx-auto", className)}>
      <Card className="shadow-lg max-h-[75vh] overflow-y-auto">
        {/* Header del wizard: solo título grande y mini descripción del paso actual */}
        <CardHeader
          className={`text-left pb-0 sticky top-0 ${blurredBackdropStyle}`}
        >
          {/* Progress indicator: solo visual, sin nombres de pasos */}
          {showProgress && (
            <WizardProgress
              totalSteps={steps.length}
              currentStep={currentStep}
              visitedSteps={visitedSteps}
              stepValidities={stepValidities}
              firstInvalidStep={firstInvalidStep}
              canGoToStep={canGoToStep}
              // stepTitles eliminado para evitar duplicidad visual
              allowStepClick={true}
              onStepClick={goToStep}
              className="mb-4"
            />
          )}
          <div className="mb-4">
            <CardTitle className="text-2xl font-bold text-foreground">
              {currentStepConfig.title}
            </CardTitle>
            {currentStepConfig.description && (
              <CardDescription className="text-muted-foreground mt-2">
                {currentStepConfig.description}
              </CardDescription>
            )}
          </div>
        </CardHeader>

        <CardContent className="px-6 pb-6">
          {/* Step content */}
          <div className="min-h-[400px]">
            <currentStepConfig.component {...stepProps} />
          </div>

          {/* Error display */}
          {Object.keys(errors).length > 0 && (
            <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-md">
              <h4 className="text-red-800 font-medium mb-2">
                {t("forms.wizard.fixErrors")}
              </h4>
              <ul className="list-disc list-inside space-y-1">
                {Object.entries(errors).map(([field, message]) => (
                  <li key={field} className="text-red-700 text-sm">
                    {t(message, { defaultValue: message })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
        {/* Controls */}
        <WizardControls
          isFirstStep={isFirstStep}
          isLastStep={isLastStep}
          isValid={isValid}
          isSubmitting={isSubmitting}
          onPrevious={previousStep}
          onNext={nextStep}
          onSubmit={submitWizard}
          onCancel={onCancel}
          timerLabel={timerLabel}
          className={`sticky bottom-0 ${blurredBackdropStyle} p-4`}
        />
      </Card>
    </div>
  );
}

export default Wizard;
