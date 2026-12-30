/**
 * The contract methods and events whose first STP release is documented, by release. The full table, with
 * the public source of each row, is json-api/sketch-thru-plan-releases.json; a test keeps the two equal.
 */
const DOCUMENTED: Readonly<Record<string, readonly string[]>> = {
  '5.12.1': [
    'GetNaming',
    'PublishNaming',
    'GetPlanViews',
    'AddPlanView',
    'UpdatePlanView',
    'DeletePlanView',
    'ListSharedViews',
    'PublishSharedView',
    'DeleteSharedView',
    'GetPhases',
    'AddPhase',
    'UpdatePhase',
    'DeletePhase',
    'NamingChanged',
    'PlanViewAdded',
    'PlanViewModified',
    'PlanViewDeleted',
    'SharedViewChanged',
    'PhaseAdded',
    'PhaseModified',
    'PhaseDeleted',
  ],
  '5.12': [
    'GetTaskHistory',
    'AddTaskComment',
    'EditTaskComment',
    'DeleteTaskComment',
    'TaskEventAdded',
    'TaskEventModified',
    'BatchStarted',
    'BatchEnded',
  ],
};

const FIRST_RELEASE: ReadonlyMap<string, string> = new Map(
  Object.entries(DOCUMENTED).flatMap(([release, names]) =>
    names.map((name): [string, string] => [name, release])
  )
);

/**
 * The first STP release that serves a method or event, by its name in the OpenRPC contract.
 * @param name - Contract name, such as "GetNaming" or "NamingChanged"
 * @returns The release, such as "5.12.1", or undefined when no public text documents it. Undefined does not
 * mean that every release serves it
 */
export function stpReleaseServing(name: string): string | undefined {
  return FIRST_RELEASE.get(name);
}
