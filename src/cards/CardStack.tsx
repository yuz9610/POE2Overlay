import type { CSSProperties, RefObject } from "react";
import type { GemReminderConfig } from "../reminders/types";
import type {
  AreaEvent,
  BuildInfo,
  CharacterInfo,
  ClientLogEvent,
  ProcessStats,
  WatcherStatus,
} from "../types";
import { DevPanel } from "../components/DevPanel";
import {
  BuildEquipmentCard,
  BuildPassivesCard,
  BuildSkillsCard,
  BuildTransitionCard,
} from "./components/BuildInfoCard";
import { CollectionTaskPanel } from "./components/CollectionTaskPanel";
import { OverlayCard } from "./components/OverlayCard";
import type { CardPanelKey } from "./types";

export interface CardStackProps {
  stackRef: RefObject<HTMLDivElement | null>;
  fillOverlayCard: boolean;
  lastArea: AreaEvent | null;
  buildInfo: BuildInfo | null;
  character: CharacterInfo | null;
  profileKey: string;
  showBuildCards: boolean;
  showTransitionCard: boolean;
  showCollection: boolean;
  isPanelCollapsed: (panel: CardPanelKey) => boolean;
  panelStyle: (panel: CardPanelKey) => CSSProperties;
  panelExpandToggles: Record<CardPanelKey, boolean>;
  expandPanel: (panel: CardPanelKey) => void;
  collapsePanel: (panel: CardPanelKey) => void;
  togglePanelExpand: (panel: CardPanelKey) => void;
  nextPanelAfterArea: () => CardPanelKey | null;
  nextPanelAfterPassives: () => CardPanelKey | null;
  nextPanelAfterTransition: () => CardPanelKey | null;
  lastExpandedPanelKey: CardPanelKey | null;
  panelSeparator: (
    upperPanel: CardPanelKey,
    lowerPanel: CardPanelKey | null,
  ) => import("react").ReactNode;
  gemReminderConfigs: GemReminderConfig[];
  collectionTasksRevision: number;
  syncAreaCompletions: () => void;
  refitExpandedPanels: () => void;
  walkthroughPreviewGearId?: string;
  walkthroughMaxCollectionTasks?: number;
  showDevPanel: boolean;
  devPanelProps: {
    clientLines: ClientLogEvent[];
    overlayLogLines: string[];
    processStats: ProcessStats | null;
    watcherStatus: WatcherStatus;
  } | null;
  devMode: boolean;
  onLastAreaUpdated?: (area: AreaEvent) => void;
}

export function CardStack({
  stackRef,
  fillOverlayCard,
  lastArea,
  buildInfo,
  character,
  profileKey,
  showBuildCards,
  showTransitionCard,
  showCollection,
  isPanelCollapsed,
  panelStyle,
  panelExpandToggles,
  expandPanel,
  collapsePanel,
  togglePanelExpand,
  nextPanelAfterArea,
  nextPanelAfterPassives,
  nextPanelAfterTransition,
  lastExpandedPanelKey,
  panelSeparator,
  gemReminderConfigs,
  collectionTasksRevision,
  syncAreaCompletions,
  refitExpandedPanels,
  walkthroughPreviewGearId,
  walkthroughMaxCollectionTasks,
  showDevPanel,
  devPanelProps,
  devMode,
  onLastAreaUpdated,
}: CardStackProps) {
  return (
    <div
      className={`stack${fillOverlayCard ? " stack--card-fill" : ""}`}
      ref={stackRef}
    >
      {lastArea && isPanelCollapsed("area") && (
        <div className="resizable-panel resizable-panel--auto">
          <OverlayCard
            area={lastArea}
            collapsed
            onExpand={() => expandPanel("area")}
          />
        </div>
      )}
      {lastArea && !isPanelCollapsed("area") && (
        <div
          className="resizable-panel"
          style={panelStyle("area")}
          data-panel-key="area"
        >
          <OverlayCard
            area={lastArea}
            devMode={devMode}
            onAreaUpdated={onLastAreaUpdated}
            expandOn={panelExpandToggles.area}
            onToggleExpand={() => togglePanelExpand("area")}
            onCollapse={() => collapsePanel("area")}
          />
        </div>
      )}
      {lastArea && panelSeparator("area", nextPanelAfterArea())}
      {showBuildCards && isPanelCollapsed("equipment") && (
        <div className="resizable-panel resizable-panel--auto">
          <BuildEquipmentCard
            build={buildInfo!}
            character={character}
            profileKey={profileKey}
            collapsed
            onExpand={() => expandPanel("equipment")}
          />
        </div>
      )}
      {showBuildCards && !isPanelCollapsed("equipment") && (
        <div
          className="resizable-panel"
          style={panelStyle("equipment")}
          data-panel-key="equipment"
          data-walkthrough-target="build-equipment"
        >
          <BuildEquipmentCard
            build={buildInfo!}
            character={character}
            profileKey={profileKey}
            walkthroughPreviewGearId={walkthroughPreviewGearId}
            expandOn={panelExpandToggles.equipment}
            onToggleExpand={() => togglePanelExpand("equipment")}
            onCollapse={() => collapsePanel("equipment")}
          />
        </div>
      )}
      {showBuildCards && panelSeparator("equipment", "skills")}
      {showBuildCards && isPanelCollapsed("skills") && (
        <div className="resizable-panel resizable-panel--auto">
          <BuildSkillsCard
            build={buildInfo!}
            character={character}
            collapsed
            onExpand={() => expandPanel("skills")}
          />
        </div>
      )}
      {showBuildCards && !isPanelCollapsed("skills") && (
        <div
          className="resizable-panel"
          style={panelStyle("skills")}
          data-panel-key="skills"
          data-walkthrough-target="build-skills"
        >
          <BuildSkillsCard
            build={buildInfo!}
            character={character}
            expandOn={panelExpandToggles.skills}
            onToggleExpand={() => togglePanelExpand("skills")}
            onCollapse={() => collapsePanel("skills")}
          />
        </div>
      )}
      {showBuildCards && panelSeparator("skills", "passives")}
      {showBuildCards && isPanelCollapsed("passives") && (
        <div className="resizable-panel resizable-panel--auto">
          <BuildPassivesCard
            build={buildInfo!}
            character={character}
            collapsed
            onExpand={() => expandPanel("passives")}
          />
        </div>
      )}
      {showBuildCards && !isPanelCollapsed("passives") && (
        <div
          className="resizable-panel"
          style={panelStyle("passives")}
          data-panel-key="passives"
          data-walkthrough-target="build-passives"
        >
          <BuildPassivesCard
            build={buildInfo!}
            character={character}
            expandOn={panelExpandToggles.passives}
            onToggleExpand={() => togglePanelExpand("passives")}
            onCollapse={() => collapsePanel("passives")}
          />
        </div>
      )}
      {showBuildCards && panelSeparator("passives", nextPanelAfterPassives())}
      {showTransitionCard && isPanelCollapsed("transition") && (
        <div className="resizable-panel resizable-panel--auto">
          <BuildTransitionCard
            build={buildInfo!}
            character={character}
            gemReminders={gemReminderConfigs}
            collapsed
            onExpand={() => expandPanel("transition")}
          />
        </div>
      )}
      {showTransitionCard && !isPanelCollapsed("transition") && (
        <div
          className="resizable-panel"
          style={panelStyle("transition")}
          data-panel-key="transition"
        >
          <BuildTransitionCard
            build={buildInfo!}
            character={character}
            gemReminders={gemReminderConfigs}
            expandOn={panelExpandToggles.transition}
            onToggleExpand={() => togglePanelExpand("transition")}
            onCollapse={() => collapsePanel("transition")}
          />
        </div>
      )}
      {showTransitionCard &&
        panelSeparator("transition", nextPanelAfterTransition())}
      {showCollection && !isPanelCollapsed("collection") && (
        <div
          className="resizable-panel"
          style={panelStyle("collection")}
          data-panel-key="collection"
          data-walkthrough-target="collection"
        >
          <CollectionTaskPanel
            character={character}
            collectionTasksRevision={collectionTasksRevision}
            expandOn={panelExpandToggles.collection}
            onToggleExpand={() => togglePanelExpand("collection")}
            onCollapse={() => collapsePanel("collection")}
            onTasksChanged={syncAreaCompletions}
            onLayoutChange={refitExpandedPanels}
            maxVisibleTasks={walkthroughMaxCollectionTasks}
          />
        </div>
      )}
      {showCollection &&
        isPanelCollapsed("collection") &&
        lastExpandedPanelKey &&
        panelSeparator(lastExpandedPanelKey, "collection")}
      {showCollection && isPanelCollapsed("collection") && (
        <div className="resizable-panel resizable-panel--auto">
          <CollectionTaskPanel
            character={character}
            collectionTasksRevision={collectionTasksRevision}
            collapsed
            onExpand={() => expandPanel("collection")}
            onTasksChanged={syncAreaCompletions}
          />
        </div>
      )}
      {showDevPanel && devPanelProps && (
        <>
          {lastExpandedPanelKey
            ? panelSeparator(lastExpandedPanelKey, "dev")
            : null}
          <div
            className="resizable-panel"
            style={panelStyle("dev")}
            data-panel-key="dev"
          >
            <DevPanel {...devPanelProps} />
          </div>
        </>
      )}
      {(lastArea || showDevPanel) && (
        <div className="stack__bottom-spacer" aria-hidden="true" />
      )}
    </div>
  );
}
