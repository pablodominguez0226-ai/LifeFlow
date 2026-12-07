import React from 'react';
import { CalendarioPage } from '../../pages/calendario';

interface CalendarViewProps {
  onOpenReplan?: (taskId: string) => void;
  onOpenNewActivity?: () => void;
  onOpenWeeklyGenerator?: () => void;
  onOpenSundayRitual?: (nextMondayStr?: string) => void;
  onOpenWorkspaceWizard?: () => void;
  onOpenSync?: () => void;
}

export const CalendarView: React.FC<CalendarViewProps> = (props) => {
  return <CalendarioPage {...props} />;
};

export default CalendarView;
