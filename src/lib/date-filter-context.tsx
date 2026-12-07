import React, { createContext, useContext, useState, useEffect } from "react";

export type DateRangeType =
  | "Today"
  | "Yesterday"
  | "Last 7 Days"
  | "Last 30 Days"
  | "This Week"
  | "Last Week"
  | "This Month"
  | "Last Month"
  | "This Quarter"
  | "Last Quarter"
  | "This Year"
  | "Last Year"
  | "Custom Range";

export interface DateFilterState {
  selectedFarm: string;
  selectedShed: string;
  rangeType: DateRangeType;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  compareMode: boolean;
  compareStartDate: string;
  compareEndDate: string;
}

interface DateFilterContextProps extends DateFilterState {
  setFilter: (updates: Partial<DateFilterState>) => void;
  resetFilter: () => void;
}

const DateFilterContext = createContext<DateFilterContextProps | undefined>(undefined);

// Helper to format Date to YYYY-MM-DD in local time
export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Calculate start/end dates based on range type
export function calculateDateRange(type: DateRangeType, customStart?: string, customEnd?: string): { start: string; end: string } {
  // Use current local date as Today anchor
  const today = new Date();
  
  let start = new Date();
  let end = new Date();

  switch (type) {
    case "Today":
      start = today;
      end = today;
      break;
    case "Yesterday": {
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      start = yesterday;
      end = yesterday;
      break;
    }
    case "Last 7 Days": {
      const past = new Date(today);
      past.setDate(today.getDate() - 6);
      start = past;
      end = today;
      break;
    }
    case "Last 30 Days": {
      const past = new Date(today);
      past.setDate(today.getDate() - 29);
      start = past;
      end = today;
      break;
    }
    case "This Week": {
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1); // Monday
      const monday = new Date(today);
      monday.setDate(diff);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      start = monday;
      end = sunday;
      break;
    }
    case "Last Week": {
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1) - 7; // Previous Monday
      const monday = new Date(today);
      monday.setDate(diff);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      start = monday;
      end = sunday;
      break;
    }
    case "This Month": {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      break;
    }
    case "Last Month": {
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 0);
      break;
    }
    case "This Quarter": {
      const quarter = Math.floor(today.getMonth() / 3);
      start = new Date(today.getFullYear(), quarter * 3, 1);
      end = new Date(today.getFullYear(), (quarter + 1) * 3, 0);
      break;
    }
    case "Last Quarter": {
      const quarter = Math.floor(today.getMonth() / 3) - 1;
      start = new Date(today.getFullYear(), quarter * 3, 1);
      end = new Date(today.getFullYear(), (quarter + 1) * 3, 0);
      break;
    }
    case "This Year": {
      start = new Date(today.getFullYear(), 0, 1);
      end = new Date(today.getFullYear(), 11, 31);
      break;
    }
    case "Last Year": {
      start = new Date(today.getFullYear() - 1, 0, 1);
      end = new Date(today.getFullYear() - 1, 11, 31);
      break;
    }
    case "Custom Range":
      return {
        start: customStart || formatLocalDate(today),
        end: customEnd || formatLocalDate(today),
      };
  }

  return {
    start: formatLocalDate(start),
    end: formatLocalDate(end),
  };
}

// Calculate compare start/end dates based on current selection
export function calculateCompareRange(type: DateRangeType, startStr: string, endStr: string): { start: string; end: string } {
  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffTime = Math.abs(end.getTime() - start.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

  // Defaults: Yesterday, Last Week, Last Month or same duration offset
  const compStart = new Date(start);
  const compEnd = new Date(end);

  if (type === "Today") {
    // compare with Yesterday
    compStart.setDate(start.getDate() - 1);
    compEnd.setDate(end.getDate() - 1);
  } else if (type === "Yesterday") {
    // compare with day before Yesterday
    compStart.setDate(start.getDate() - 1);
    compEnd.setDate(end.getDate() - 1);
  } else {
    // compare with prior period of same duration
    compStart.setDate(start.getDate() - diffDays);
    compEnd.setDate(end.getDate() - diffDays);
  }

  return {
    start: formatLocalDate(compStart),
    end: formatLocalDate(compEnd),
  };
}

const DEFAULT_STATE: DateFilterState = {
  selectedFarm: "All Farms",
  selectedShed: "All Sheds",
  rangeType: "Today",
  startDate: formatLocalDate(new Date()),
  endDate: formatLocalDate(new Date()),
  compareMode: false,
  compareStartDate: formatLocalDate(new Date(Date.now() - 86400000)),
  compareEndDate: formatLocalDate(new Date(Date.now() - 86400000)),
};

export const DateFilterContextProps = DateFilterContext;

export const DateFilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<DateFilterState>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("poultra_global_date_filter");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error("Failed to parse date filter state from localStorage", e);
        }
      }
    }
    return DEFAULT_STATE;
  });

  useEffect(() => {
    localStorage.setItem("poultra_global_date_filter", JSON.stringify(state));
  }, [state]);

  const setFilter = (updates: Partial<DateFilterState>) => {
    setState((prev) => {
      const next = { ...prev, ...updates };
      
      // If rangeType, startDate, or endDate changed, recalculate ranges
      if (updates.rangeType || updates.startDate || updates.endDate) {
        const { start, end } = calculateDateRange(
          next.rangeType,
          next.startDate,
          next.endDate
        );
        next.startDate = start;
        next.endDate = end;

        const comp = calculateCompareRange(next.rangeType, start, end);
        next.compareStartDate = comp.start;
        next.compareEndDate = comp.end;
      }
      return next;
    });
  };

  const resetFilter = () => {
    setState(DEFAULT_STATE);
  };

  return (
    <DateFilterContext.Provider value={{ ...state, setFilter, resetFilter }}>
      {children}
    </DateFilterContext.Provider>
  );
};

export const useDateFilter = () => {
  const context = useContext(DateFilterContext);
  if (!context) {
    throw new Error("useDateFilter must be used within a DateFilterProvider");
  }
  return context;
};
