import { AnimatePresence, easeIn, easeOut, useIsPresent } from "motion/react"
import Link from "next/link"
import { useState } from "react"
import { ArrowRightIcon } from "@/components/Icons"
import { tools } from "../tools"
import Illustration from "./Illustration"
import {
  List,
  Panel,
  Preview,
  PreviewContent,
  PreviewDescription,
  PreviewName,
  ToolArrow,
  ToolIcon,
  ToolName,
  ToolRow,
  ToolSummary,
  Tools,
  ToolText,
} from "./MegaMenu.styled"

type Props = {
  id: string
  close: () => void
}

export default function MegaMenu({ id, close }: Props) {
  const [active, setActive] = useState(tools[0])
  // The panel lingers during its exit animation: keep it out of the tab order and a11y tree meanwhile
  const isPresent = useIsPresent()

  return (
    <Panel
      id={id}
      inert={!isPresent}
      initial={{ y: -8, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -8, opacity: 0, transition: { duration: 0.15, ease: easeIn } }}
      transition={{ duration: 0.18, ease: easeOut }}
    >
      <Tools>
        <List role="list">
          {tools.map((tool) => (
            <ToolRow key={tool.name} data-active={active === tool}>
              <Link
                href={tool.slug}
                onClick={close}
                onMouseEnter={() => setActive(tool)}
                onFocus={() => setActive(tool)}
              >
                <ToolIcon>{tool.icon}</ToolIcon>
                <ToolText>
                  <ToolName>{tool.name}</ToolName>
                  <ToolSummary>{tool.summary}</ToolSummary>
                </ToolText>
                <ToolArrow>
                  <ArrowRightIcon />
                </ToolArrow>
              </Link>
            </ToolRow>
          ))}
        </List>
      </Tools>
      <Preview>
        <AnimatePresence initial={false} mode="popLayout">
          <PreviewContent
            key={active.name}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.08, ease: easeIn } }}
            transition={{ duration: 0.2, ease: easeOut }}
          >
            <PreviewName>{active.name}</PreviewName>
            <PreviewDescription>{active.description}</PreviewDescription>
            <Illustration
              kind={active.visual.kind}
              title={active.visual.title}
              icon={active.icon}
            />
          </PreviewContent>
        </AnimatePresence>
      </Preview>
    </Panel>
  )
}
