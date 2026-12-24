"use client"

import { createFormHook } from "@tanstack/react-form"
import { lazy } from "react"

import { fieldContext, formContext } from "@/hooks/formContext"

export { parcelFormOpts, taxFormOpts } from "@/shared/formOpts"

const InputField = lazy(() => import("@/components/Forms/Input"))
const RadioField = lazy(() => import("@/components/Forms/Radio"))
const SelectField = lazy(() => import("@/components/Forms/Select"))
const SubscribeButton = lazy(() => import("@/components/Forms/SubscribeButton"))

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    InputField,
    RadioField,
    SelectField,
  },
  formComponents: {
    SubscribeButton,
  },
})
