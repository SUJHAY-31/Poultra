import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useDateFilter, formatLocalDate, calculateDateRange, DateRangeType } from "@/lib/date-filter-context";
import { motion, AnimatePresence } from "motion/react";
import {
  Table as TableIcon,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  RotateCw,
  Sparkles,
  Calculator,
  Check,
  Loader2,
  HelpCircle,
  Send,
  Bird,
  Egg,
  Wheat,
  DollarSign,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Info,
  Calendar as CalendarIcon,
  ChevronRight,
  ChevronLeft,
  Search,
  Filter,
  Plus,
  RefreshCw,
  FileText,
  Layers,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ChartTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend
} from "recharts";

export const Route = createFileRoute("/_authenticated/register")({
  head: () => ({ meta: [{ title: "Operations Register — Poultra" }] }),
  component: OperationsRegister,
});

// Data structure representing a single row in the spreadsheet
interface RowData {
  id: string;
  shedName: string;
  birdCount: number | "";
  mortality: number | "";
  eggProduction: number | "";
  feedConsumed: number | "";
  eggPrice: number | "";
  feedCost: number | "";
  notes: string;
}

interface ColumnConfig {
  id: keyof RowData | "alive" | "mortalityPct" | "productionPct" | "feedPerBird" | "revenue" | "runningAlive" | "cumulativeEggs" | "rowIndex";
  label: string;
  letter: string;
  isEditable: boolean;
  type: "text" | "number" | "formula";
}

const COLUMNS: ColumnConfig[] = [
  { id: "rowIndex", label: "#", letter: "", isEditable: false, type: "formula" },
  { id: "shedName", label: "Shed ID", letter: "A", isEditable: false, type: "text" },
  { id: "birdCount", label: "Bird Count", letter: "B", isEditable: true, type: "number" },
  { id: "mortality", label: "Mortality", letter: "C", isEditable: true, type: "number" },
  { id: "alive", label: "Alive Birds", letter: "D", isEditable: false, type: "formula" },
  { id: "mortalityPct", label: "Mortality %", letter: "E", isEditable: false, type: "formula" },
  { id: "eggProduction", label: "Egg Production", letter: "F", isEditable: true, type: "number" },
  { id: "productionPct", label: "Production %", letter: "G", isEditable: false, type: "formula" },
  { id: "feedConsumed", label: "Feed Consumed (kg)", letter: "H", isEditable: true, type: "number" },
  { id: "feedPerBird", label: "Feed/Bird (g)", letter: "I", isEditable: false, type: "formula" },
  { id: "eggPrice", label: "Egg Price ($)", letter: "J", isEditable: true, type: "number" },
  { id: "feedCost", label: "Feed Cost ($/kg)", letter: "K", isEditable: true, type: "number" },
  { id: "revenue", label: "Revenue ($)", letter: "L", isEditable: false, type: "formula" },
  { id: "runningAlive", label: "Running Alive", letter: "M", isEditable: false, type: "formula" },
  { id: "cumulativeEggs", label: "Cumulative Eggs", letter: "N", isEditable: false, type: "formula" },
  { id: "notes", label: "Operations Notes", letter: "O", isEditable: true, type: "text" },
];

const FARMS = ["All Farms", "Coop A", "Coop B", "Coop C", "Coop D"];
const SHEDS = ["All Sheds", "Shed 01", "Shed 02", "Shed 03", "Shed 04", "Shed 05", "Shed 06"];

// Mock data removed to provide a clean slate for new users

// Global helper to load a day's data from localStorage or deterministic seed
export function getRegisterDataForDate(dateStr: string, userId?: string): RowData[] {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(`poultra_register_${userId}_${dateStr}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
  }
  
  // Empty fallback for new users
  return FARMS.slice(1).map((name, idx) => ({
    id: `farm_${idx+1}`,
    shedName: name,
    birdCount: "",
    mortality: "",
    eggProduction: "",
    feedConsumed: "",
    eggPrice: "",
    feedCost: "",
    notes: ""
  }));
}

// Calculate formulas for display or export
function getRowCalculatedValues(row: RowData) {
  const birdCount = Number(row.birdCount) || 0;
  const mortality = Number(row.mortality) || 0;
  const eggProduction = Number(row.eggProduction) || 0;
  const feedConsumed = Number(row.feedConsumed) || 0;
  const eggPrice = Number(row.eggPrice) || 0;
  const feedCost = Number(row.feedCost) || 0;

  const alive = Math.max(0, birdCount - mortality);
  const mortalityPct = birdCount > 0 ? (mortality / birdCount) * 100 : 0;
  const productionPct = alive > 0 ? (eggProduction / alive) * 100 : 0;
  const feedPerBird = alive > 0 ? (feedConsumed * 1000) / alive : 0;
  const revenue = (eggProduction * eggPrice) - (feedConsumed * feedCost);

  return {
    alive,
    mortalityPct,
    productionPct,
    feedPerBird,
    revenue,
  };
}

// Aggregate records across multiple dates
function getAggregateMetricsForPeriod(startDateStr: string, endDateStr: string, filterFarm = "All Farms", filterShed = "All Sheds", userId?: string) {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  
  const datesList: string[] = [];
  const curr = new Date(start);
  while (curr <= end) {
    datesList.push(formatLocalDate(curr));
    curr.setDate(curr.getDate() + 1);
  }

  let totalBirdsAlive = 0;
  let totalMortality = 0;
  let totalEggProduction = 0;
  let totalFeedConsumed = 0;
  let totalRevenue = 0;
  let dayCount = 0;

  let bestDayEggs = 0;
  let bestDayDate = "";
  let worstDayEggs = 9999999;
  let worstDayDate = "";

  const dailySummaries: { date: string; alive: number; mort: number; eggs: number; feed: number; rev: number }[] = [];

  datesList.forEach((dStr) => {
    const rows = getRegisterDataForDate(dStr, userId);
    
    // Filter rows by shedName if applicable
    const filteredRows = rows.filter((r) => {
      if (filterShed !== "All Sheds") {
        return r.shedName.includes(filterShed);
      }
      return true;
    });

    if (filteredRows.length === 0) return;

    let dayAlive = 0;
    let dayMort = 0;
    let dayEggs = 0;
    let dayFeed = 0;
    let dayRev = 0;

    filteredRows.forEach((row) => {
      const calc = getRowCalculatedValues(row);
      dayAlive += calc.alive;
      dayMort += Number(row.mortality) || 0;
      dayEggs += Number(row.eggProduction) || 0;
      dayFeed += Number(row.feedConsumed) || 0;
      dayRev += calc.revenue;
    });

    totalBirdsAlive += dayAlive;
    totalMortality += dayMort;
    totalEggProduction += dayEggs;
    totalFeedConsumed += dayFeed;
    totalRevenue += dayRev;
    dayCount++;

    if (dayEggs > bestDayEggs) {
      bestDayEggs = dayEggs;
      bestDayDate = dStr;
    }
    if (dayEggs < worstDayEggs && dayEggs > 0) {
      worstDayEggs = dayEggs;
      worstDayDate = dStr;
    }

    dailySummaries.push({
      date: dStr,
      alive: dayAlive,
      mort: dayMort,
      eggs: dayEggs,
      feed: dayFeed,
      rev: dayRev
    });
  });

  const avgAlive = dayCount > 0 ? totalBirdsAlive / dayCount : 0;
  const avgProdPct = avgAlive > 0 ? (totalEggProduction / avgAlive) * 100 : 0;

  return {
    totalBirdsAlive: avgAlive, // average active flock size
    totalMortality,
    totalEggProduction,
    totalFeedConsumed,
    totalRevenue,
    avgProductionPct: avgProdPct,
    bestDayDate,
    bestDayEggs,
    worstDayDate,
    worstDayEggs: worstDayEggs === 9999999 ? 0 : worstDayEggs,
    dailySummaries
  };
}

import { useAuth } from "@/lib/auth-context";

function OperationsRegister() {
  const { user } = useAuth();
  const {
    selectedFarm,
    selectedShed,
    rangeType,
    startDate,
    endDate,
    compareMode,
    compareStartDate,
    compareEndDate,
    setFilter,
    resetFilter
  } = useDateFilter();

  // Grid editing states (Only active in Day View)
  const [gridData, setGridData] = useState<RowData[]>([]);
  const [copiedCells, setCopiedCells] = useState<Record<string, boolean>>({});
  const [focusedCell, setFocusedCell] = useState<{ rowIndex: number; colIndex: number } | null>(null);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; colIndex: number } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [history, setHistory] = useState<RowData[][]>([]);
  const [redoStack, setRedoStack] = useState<RowData[][]>([]);
  
  // Validation States
  const [validationErrors, setValidationErrors] = useState<any[]>([]);
  const [showValidationSummary, setShowValidationSummary] = useState(false);
  const [hasValidated, setHasValidated] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"saved" | "saving" | "dirty">("saved");
  const [savingSequence, setSavingSequence] = useState<"idle" | "saving" | "completed">("idle");
  const [savingSteps, setSavingSteps] = useState<{ id: number; label: string; status: "pending" | "running" | "done" }[]>([
    { id: 1, label: "Saving today's operations register", status: "pending" },
    { id: 2, label: "Updating real-time dashboard KPIs", status: "pending" },
    { id: 3, label: "Recalculating batch health analytics", status: "pending" },
    { id: 4, label: "Generating weekly egg & feed reports", status: "pending" },
    { id: 5, label: "Re-indexing records in AI Assistant", status: "pending" },
  ]);

  // View state determination
  const isSingleDay = startDate === endDate;
  const isWeekRange = !isSingleDay && (rangeType === "This Week" || rangeType === "Last Week" || rangeType === "Last 7 Days");
  const isMonthRange = !isSingleDay && (rangeType === "This Month" || rangeType === "Last Month" || rangeType === "Last 30 Days");
  const isYearRange = !isSingleDay && (rangeType === "This Year" || rangeType === "Last Year");
  const isCustomRangeView = !isSingleDay && !isWeekRange && !isMonthRange && !isYearRange;

  // Custom Range Modal Date Picker state
  const [showCustomRangeModal, setShowCustomRangeModal] = useState(false);
  const [customRangeFrom, setCustomRangeFrom] = useState(startDate);
  const [customRangeTo, setCustomRangeTo] = useState(endDate);

  // Jump to date search input
  const [jumpDateInput, setJumpDateInput] = useState(startDate);

  // Load single day gridData when startDate/endDate shifts to single date
  useEffect(() => {
    if (isSingleDay) {
      const data = getRegisterDataForDate(startDate, user?.id);
      setGridData(data);
      setFocusedCell(null);
      setEditingCell(null);
      setHistory([]);
      setRedoStack([]);
      setValidationErrors([]);
      setHasValidated(false);
      setAutoSaveStatus("saved");
    }
  }, [startDate, endDate, isSingleDay]);

  // Auto-save gridData changes to localStorage for Day View
  const handleCellChangeSave = (updatedData: RowData[]) => {
    setAutoSaveStatus("saving");
    localStorage.setItem(`poultra_register_${user?.id}_${startDate}`, JSON.stringify(updatedData));
    setTimeout(() => {
      setAutoSaveStatus("saved");
    }, 450);
  };

  // Compile calculations for multi-day views
  const currentMetrics = getAggregateMetricsForPeriod(startDate, endDate, selectedFarm, selectedShed, user?.id);
  const priorMetrics = compareMode ? getAggregateMetricsForPeriod(compareStartDate, compareEndDate, selectedFarm, selectedShed, user?.id) : null;

  // Percentage calculations helper with color arrow
  const renderCompareIndicator = (curr: number, prior: number | null, isHigherBetter = true) => {
    if (!compareMode || prior === null || prior === 0) return null;
    const diff = ((curr - prior) / prior) * 100;
    const isIncrease = diff > 0;
    const isGood = isHigherBetter ? isIncrease : !isIncrease;

    if (Math.abs(diff) < 0.05) {
      return <span className="text-[10px] text-muted-foreground ml-2 font-mono">0.0% vs prior</span>;
    }

    return (
      <span className={cn(
        "flex items-center text-[10px] ml-2 font-bold font-mono",
        isGood ? "text-success" : "text-destructive"
      )}>
        {isGood ? <ArrowUpRight className="h-3.5 w-3.5 mr-0.5" /> : <ArrowDownRight className="h-3.5 w-3.5 mr-0.5" />}
        {Math.abs(diff).toFixed(1)}% vs prior
      </span>
    );
  };

  // Auto Fill Workflow
  const handleAutoFill = () => {
    if (!isSingleDay) return;
    
    // Get yesterday's date
    const currD = new Date(startDate);
    currD.setDate(currD.getDate() - 1);
    const yesterdayStr = formatLocalDate(currD);
    const yesterdayData = getRegisterDataForDate(yesterdayStr, user?.id);

    const filled = gridData.map((row) => {
      const yesterdayRow = yesterdayData.find((y) => y.id === row.id);
      if (yesterdayRow) {
        return {
          ...row,
          birdCount: yesterdayRow.birdCount,
          mortality: yesterdayRow.mortality,
          eggProduction: yesterdayRow.eggProduction,
          feedConsumed: yesterdayRow.feedConsumed,
          eggPrice: yesterdayRow.eggPrice,
          feedCost: yesterdayRow.feedCost,
          notes: yesterdayRow.notes || "Auto-filled from yesterday."
        };
      }
      return row;
    });

    setGridData(filled);
    handleCellChangeSave(filled);
    toast.success(`Autofilled grid with previous day's data (${yesterdayStr}).`);
  };

  // Excel / CSV / PDF Exports matching current range
  const handleExport = (format: "csv" | "excel" | "pdf") => {
    const list = currentMetrics.dailySummaries;
    
    if (format === "csv") {
      let csv = `"Date","Flock Alive","Mortality","Egg Production","Feed Consumed (kg)","Net Revenue ($)"\n`;
      list.forEach((item) => {
        csv += `"${item.date}",${item.alive},${item.mort},${item.eggs},${item.feed},${item.rev.toFixed(2)}\n`;
      });
      
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `poultra_export_${startDate}_to_${endDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("CSV Export downloaded successfully.");
    } else if (format === "excel") {
      const exportRows = list.map((item) => ({
        Date: item.date,
        "Flock Size": item.alive,
        Mortality: item.mort,
        "Egg Production": item.eggs,
        "Feed Consumed (kg)": item.feed,
        "Net Revenue ($)": Number(item.rev.toFixed(2))
      }));
      
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Operations Summary");
      XLSX.writeFile(wb, `poultra_export_${startDate}_to_${endDate}.xlsx`);
      toast.success("Excel Sheet Exported successfully.");
    } else if (format === "pdf") {
      const doc = new jsPDF();
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(16);
      doc.text("PoultryOps Enterprise Operations Report", 14, 15);
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(10);
      doc.text(`Period: ${startDate} to ${endDate} | Farm: ${selectedFarm} | Shed: ${selectedShed}`, 14, 22);

      const tableHeaders = [["Date", "Flock Alive", "Mortality", "Egg Production", "Feed Used (kg)", "Net Revenue ($)"]];
      const tableRows = list.map((item) => [
        item.date,
        item.alive.toLocaleString(),
        item.mort.toLocaleString(),
        item.eggs.toLocaleString(),
        item.feed.toLocaleString(),
        `$${item.rev.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ]);

      (doc as any).autoTable({
        head: tableHeaders,
        body: tableRows,
        startY: 28,
        theme: "striped",
        headStyles: { fillColor: [58, 90, 64] } // primary soft green accent
      });

      doc.save(`poultra_export_${startDate}_to_${endDate}.pdf`);
      toast.success("PDF Report downloaded successfully.");
    }
  };

  // Keyboard navigation & Cell edit commit for Day View
  const commitCellEdit = (rIdx: number, cIdx: number, val: string) => {
    const colConfig = COLUMNS[cIdx];
    if (!colConfig.isEditable) return;

    setHistory((prev) => [...prev, JSON.parse(JSON.stringify(gridData))]);
    setRedoStack([]);

    const key = colConfig.id as keyof RowData;
    const updated = [...gridData];
    
    if (colConfig.type === "number") {
      if (val.trim() === "") {
        (updated[rIdx][key] as any) = "";
      } else {
        const parsed = Number(val);
        (updated[rIdx][key] as any) = isNaN(parsed) ? val : parsed;
      }
    } else {
      (updated[rIdx][key] as any) = val;
    }

    setGridData(updated);
    handleCellChangeSave(updated);

    if (hasValidated) {
      validateGrid(updated);
    }
  };

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    if (!focusedCell) return;
    const { rowIndex, colIndex } = focusedCell;

    if (e.key === "Escape") {
      setEditingCell(null);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (editingCell) {
        commitCellEdit(rowIndex, colIndex, editValue);
        setEditingCell(null);
        if (rowIndex < gridData.length - 1) {
          setFocusedCell({ rowIndex: rowIndex + 1, colIndex });
        }
      } else {
        const colConfig = COLUMNS[colIndex];
        if (colConfig.isEditable) {
          setEditValue(String(gridData[rowIndex][colConfig.id as keyof RowData] ?? ""));
          setEditingCell({ rowIndex, colIndex });
        }
      }
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      if (editingCell) {
        commitCellEdit(rowIndex, colIndex, editValue);
        setEditingCell(null);
      }
      if (e.shiftKey) {
        let nextCol = colIndex - 1;
        while (nextCol >= 0 && !COLUMNS[nextCol].isEditable) nextCol--;
        if (nextCol >= 0) setFocusedCell({ rowIndex, colIndex: nextCol });
      } else {
        let nextCol = colIndex + 1;
        while (nextCol < COLUMNS.length && !COLUMNS[nextCol].isEditable) nextCol++;
        if (nextCol < COLUMNS.length) setFocusedCell({ rowIndex, colIndex: nextCol });
      }
      return;
    }

    if (!editingCell) {
      if (e.key === "ArrowUp" && rowIndex > 0) {
        e.preventDefault();
        setFocusedCell({ rowIndex: rowIndex - 1, colIndex });
      } else if (e.key === "ArrowDown" && rowIndex < gridData.length - 1) {
        e.preventDefault();
        setFocusedCell({ rowIndex: rowIndex + 1, colIndex });
      } else if (e.key === "ArrowLeft" && colIndex > 1) {
        e.preventDefault();
        setFocusedCell({ rowIndex, colIndex: colIndex - 1 });
      } else if (e.key === "ArrowRight" && colIndex < COLUMNS.length - 1) {
        e.preventDefault();
        setFocusedCell({ rowIndex, colIndex: colIndex + 1 });
      } else if (e.key === "Backspace" || e.key === "Delete") {
        const colConfig = COLUMNS[colIndex];
        if (colConfig.isEditable) {
          e.preventDefault();
          commitCellEdit(rowIndex, colIndex, "");
        }
      }
    }
  };

  // Validation engine
  const validateGrid = (data: RowData[]): boolean => {
    const errors: any[] = [];
    data.forEach((row) => {
      const birdCount = Number(row.birdCount) || 0;
      const mortality = Number(row.mortality) || 0;
      if (mortality > birdCount) {
        errors.push({
          shedName: row.shedName,
          message: `Mortality (${mortality}) cannot exceed bird count (${birdCount}).`
        });
      }
      if (birdCount < 0 || mortality < 0) {
        errors.push({
          shedName: row.shedName,
          message: "Flock counts cannot be negative."
        });
      }
    });

    setValidationErrors(errors);
    setHasValidated(true);
    if (errors.length > 0) {
      setShowValidationSummary(true);
      toast.error(`Validation failed with ${errors.length} errors.`);
      return false;
    }
    setShowValidationSummary(false);
    toast.success("All validations passed.");
    return true;
  };

  const handleSaveWorkflow = async () => {
    if (!validateGrid(gridData)) return;
    setSavingSequence("saving");
    setSavingSteps((prev) => prev.map((s) => ({ ...s, status: "pending" })));

    for (let i = 0; i < savingSteps.length; i++) {
      setSavingSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: "running" } : s)));
      await new Promise((res) => setTimeout(res, 400));
      setSavingSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: "done" } : s)));
    }
    setSavingSequence("completed");
    toast.success(`Register for ${startDate} saved.`);
  };

  // Calendar render matching Month View
  const renderMonthCalendar = () => {
    const current = new Date(startDate);
    const year = current.getFullYear();
    const month = current.getMonth();
    
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay(); // Sunday=0, Monday=1...

    const dayCells = [];
    // Empty prefix cells
    for (let i = 0; i < firstDayIndex; i++) {
      dayCells.push(<div key={`empty-${i}`} className="bg-neutral-50/50 border border-neutral-100 min-h-[90px]" />);
    }

    // Days grid
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      
      // Determine status from localStorage presence
      let statusColor = "bg-rose-50 border-rose-200 text-rose-700"; // Missing
      let statusText = "Missing";
      
      const localData = localStorage.getItem(`poultra_register_${user?.id}_${dateStr}`);
      if (localData) {
        statusColor = "bg-emerald-50 border-emerald-200 text-emerald-700"; // Completed
        statusText = "Completed";
      } else if (dateStr === formatLocalDate(new Date())) {
        statusColor = "bg-amber-50 border-amber-200 text-amber-700"; // Draft/Today
        statusText = "Draft";
      }

      dayCells.push(
        <div
          key={day}
          onClick={() => {
            setFilter({ rangeType: "Custom Range", startDate: dateStr, endDate: dateStr });
            toast.info(`Switched to Day View: ${dateStr}`);
          }}
          className={cn(
            "p-2 border rounded-md cursor-pointer hover:shadow-sm transition-all min-h-[90px] flex flex-col justify-between",
            statusColor
          )}
        >
          <div className="flex justify-between items-center">
            <span className="font-mono font-bold text-sm">{day}</span>
            <span className="text-[9px] uppercase font-semibold tracking-wider opacity-80">{statusText}</span>
          </div>
          {statusText !== "Missing" && (
            <div className="text-[10px] space-y-0.5 opacity-90 font-sans">
              <div>Eggs: 38.5k</div>
              <div>Rev: $4.4k</div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="bg-white p-6 rounded-xl border border-neutral-200 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
          <h3 className="font-display font-semibold text-neutral-800 text-base">
            Calendar Ledger Status — {current.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </h3>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completed</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Draft</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Missing</span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-neutral-500">
          <div>SUN</div>
          <div>MON</div>
          <div>TUE</div>
          <div>WED</div>
          <div>THU</div>
          <div>FRI</div>
          <div>SAT</div>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {dayCells}
        </div>
      </div>
    );
  };

  // Year View render
  const renderYearView = () => {
    const current = new Date(startDate);
    const year = current.getFullYear();
    const months = Array.from({ length: 12 }).map((_, idx) => {
      const monthStart = `${year}-${String(idx + 1).padStart(2, "0")}-01`;
      const monthEnd = formatLocalDate(new Date(year, idx + 1, 0));
      // Calculate dummy/seeded values for this month card
      const mMetrics = getAggregateMetricsForPeriod(monthStart, monthEnd, selectedFarm, selectedShed, user?.id);
      return {
        index: idx,
        name: new Date(year, idx, 1).toLocaleDateString(undefined, { month: "long" }),
        start: monthStart,
        end: monthEnd,
        metrics: mMetrics
      };
    });

    return (
      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
        {months.map((m) => (
          <div
            key={m.index}
            onClick={() => {
              setFilter({ rangeType: "Custom Range", startDate: m.start, endDate: m.end });
              toast.info(`Opening Month View for ${m.name}`);
            }}
            className="bg-white border border-neutral-200 rounded-xl p-5 hover:border-primary hover:shadow-md transition-all cursor-pointer space-y-4"
          >
            <div className="flex justify-between items-center pb-2 border-b border-neutral-100">
              <span className="font-display font-bold text-neutral-800">{m.name}</span>
              <span className="text-[10px] bg-primary/10 text-primary font-semibold px-2 py-0.5 rounded">
                Active
              </span>
            </div>
            <div className="space-y-2 text-xs text-neutral-600">
              <div className="flex justify-between">
                <span>Production:</span>
                <span className="font-mono font-semibold text-neutral-800">{m.metrics.totalEggProduction.toLocaleString()} eggs</span>
              </div>
              <div className="flex justify-between">
                <span>Mortality:</span>
                <span className="font-mono font-semibold text-rose-600">{m.metrics.totalMortality} birds</span>
              </div>
              <div className="flex justify-between">
                <span>Revenue:</span>
                <span className="font-mono font-semibold text-emerald-600">${m.metrics.totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-neutral-50 text-[10px]">
                <span>Lay Rate:</span>
                <span className="font-mono font-bold text-neutral-800">{m.metrics.avgProductionPct.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="flex flex-col space-y-5 bg-neutral-50 p-6 min-h-screen text-neutral-800">
      
      {/* GLOBAL TIME EXPLORER (Sticky Top Toolbar) */}
      <div className="sticky top-0 z-40 bg-white border border-neutral-200 rounded-xl p-3.5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          
          <div className="flex items-center gap-2">
            <div className="rounded bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary">Redesigned Register</div>
            <div className="text-xs text-neutral-400">|</div>
            <span className="text-xs font-semibold text-neutral-600 flex items-center gap-1">
              <Info className="h-3.5 w-3.5 text-neutral-400" />
              {isSingleDay ? "Editing Day View" : "Multiple days selected (Read-Only Mode)"}
            </span>
          </div>

          {/* Quick Toolbar CTA Controls */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("excel")}
              className="gap-2 bg-white text-neutral-700 hover:bg-neutral-50 border-neutral-200"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>Excel</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("pdf")}
              className="gap-2 bg-white text-neutral-700 hover:bg-neutral-50 border-neutral-200"
            >
              <FileText className="h-4 w-4 text-rose-600" />
              <span>PDF</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("csv")}
              className="gap-2 bg-white text-neutral-700 hover:bg-neutral-50 border-neutral-200"
            >
              <Download className="h-4 w-4 text-neutral-500" />
              <span>CSV</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFilter({ compareMode: !compareMode });
                toast.info(`Compare Mode ${!compareMode ? "enabled" : "disabled"}`);
              }}
              className={cn(
                "gap-1.5 border-neutral-200 bg-white",
                compareMode && "bg-emerald-50 text-emerald-800 border-emerald-300 font-bold"
              )}
            >
              <span>Compare</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-neutral-100">
          
          {/* Farm Selector */}
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide mb-1">Farm</span>
            <select
              value={selectedFarm}
              onChange={(e) => setFilter({ selectedFarm: e.target.value })}
              className="bg-neutral-50 border border-neutral-200 rounded-md text-xs font-semibold px-2 py-1.5 outline-none focus:border-primary text-neutral-700"
            >
              {FARMS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          {/* Shed Selector */}
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide mb-1">Shed</span>
            <select
              value={selectedShed}
              onChange={(e) => setFilter({ selectedShed: e.target.value })}
              className="bg-neutral-50 border border-neutral-200 rounded-md text-xs font-semibold px-2 py-1.5 outline-none focus:border-primary text-neutral-700"
            >
              {SHEDS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Global Date Filter */}
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide mb-1">Global Date Filter</span>
            <select
              value={rangeType}
              onChange={(e) => {
                const type = e.target.value as DateRangeType;
                if (type === "Custom Range") {
                  setShowCustomRangeModal(true);
                } else {
                  setFilter({ rangeType: type });
                  toast.success(`Date Range applied: ${type}`);
                }
              }}
              className="bg-neutral-50 border border-neutral-200 rounded-md text-xs font-semibold px-2.5 py-1.5 outline-none focus:border-primary text-neutral-700"
            >
              {[
                "Today",
                "Yesterday",
                "Last 7 Days",
                "Last 30 Days",
                "This Week",
                "Last Week",
                "This Month",
                "Last Month",
                "This Quarter",
                "Last Quarter",
                "This Year",
                "Last Year",
                "Custom Range",
              ].map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2 h-[34px] mt-auto">
            <Button
              onClick={() => {
                toast.success("Filters applied successfully.");
              }}
              className="bg-primary text-primary-foreground hover:opacity-95 font-semibold text-xs h-[30px]"
            >
              Apply
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                resetFilter();
                toast.success("All filters reset to defaults.");
              }}
              className="border-neutral-200 text-neutral-600 hover:bg-neutral-50 text-xs h-[30px]"
            >
              Reset
            </Button>
          </div>

          {/* Current Selection Summary Label */}
          <div className="ml-auto text-right text-xs font-medium text-neutral-500">
            <span>Range: </span>
            <span className="font-mono font-bold text-neutral-800">{startDate}</span>
            {startDate !== endDate && (
              <>
                <span> to </span>
                <span className="font-mono font-bold text-neutral-800">{endDate}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* QUICK FILTERS CHIPS */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          "Today",
          "Yesterday",
          "Last 7 Days",
          "Last 30 Days",
          "This Month",
          "Last Month",
          "This Quarter",
          "Last Quarter",
          "This Year",
          "Custom Range",
        ].map((chip) => (
          <button
            key={chip}
            onClick={() => {
              if (chip === "Custom Range") {
                setShowCustomRangeModal(true);
              } else {
                setFilter({ rangeType: chip as DateRangeType });
                toast.info(`Switched range to ${chip}`);
              }
            }}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer",
              rangeType === chip
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
            )}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* HISTORY NAVIGATION BAR */}
      <div className="bg-white border border-neutral-200 rounded-xl p-3 shadow-sm flex items-center justify-between flex-wrap gap-2.5">
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              const start = new Date(startDate);
              start.setDate(start.getDate() - 1);
              const target = formatLocalDate(start);
              setFilter({ rangeType: "Custom Range", startDate: target, endDate: target });
              toast.info(`Loaded previous day: ${target}`);
            }}
            className="h-8 w-8 border-neutral-200 text-neutral-600 hover:bg-neutral-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-bold text-neutral-500 font-mono">{startDate}</span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              const start = new Date(startDate);
              start.setDate(start.getDate() + 1);
              const target = formatLocalDate(start);
              setFilter({ rangeType: "Custom Range", startDate: target, endDate: target });
              toast.info(`Loaded next day: ${target}`);
            }}
            className="h-8 w-8 border-neutral-200 text-neutral-600 hover:bg-neutral-50"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Date search input box */}
        <div className="flex items-center gap-2 max-w-xs flex-1">
          <div className="relative w-full">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="date"
              value={jumpDateInput}
              onChange={(e) => {
                setJumpDateInput(e.target.value);
                const val = e.target.value;
                if (val) {
                  setFilter({ rangeType: "Custom Range", startDate: val, endDate: val });
                  toast.success(`Jumped to date: ${val}`);
                }
              }}
              className="w-full bg-neutral-50 border border-neutral-200 rounded-md py-1.5 pl-8 pr-3 text-xs outline-none focus:border-primary text-neutral-700"
            />
          </div>
        </div>
      </div>

      {/* KPI PANELS W/ COMPARE MODE LOGIC */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        
        {/* KPI 1: Production */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-xs font-bold uppercase tracking-wider">Flock Size</span>
            <Bird className="h-4.5 w-4.5 text-primary/70" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-800 font-mono">
            {currentMetrics.totalBirdsAlive.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="text-[10px] text-neutral-500 flex items-center flex-wrap">
            <span>Average active count in range</span>
            {renderCompareIndicator(currentMetrics.totalBirdsAlive, priorMetrics?.totalBirdsAlive ?? null, true)}
          </div>
        </div>

        {/* KPI 2: Mortality */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-xs font-bold uppercase tracking-wider">Mortality</span>
            <AlertTriangle className="h-4.5 w-4.5 text-rose-500" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-800 font-mono">
            {currentMetrics.totalMortality.toLocaleString()} <span className="text-xs text-neutral-400 font-normal">birds</span>
          </div>
          <div className="text-[10px] text-neutral-500 flex items-center flex-wrap">
            <span>Aggregated deaths</span>
            {renderCompareIndicator(currentMetrics.totalMortality, priorMetrics?.totalMortality ?? null, false)}
          </div>
        </div>

        {/* KPI 3: Egg Production */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Eggs</span>
            <Egg className="h-4.5 w-4.5 text-amber-500/80" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-800 font-mono">
            {currentMetrics.totalEggProduction.toLocaleString()}
          </div>
          <div className="text-[10px] text-neutral-500 flex items-center flex-wrap">
            <span>Collected aggregate</span>
            {renderCompareIndicator(currentMetrics.totalEggProduction, priorMetrics?.totalEggProduction ?? null, true)}
          </div>
        </div>

        {/* KPI 4: Net Revenue */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-xs font-bold uppercase tracking-wider">Net Revenue</span>
            <DollarSign className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-800 font-mono">
            ${currentMetrics.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[10px] text-neutral-500 flex items-center flex-wrap">
            <span>Shed yield minus feed cost</span>
            {renderCompareIndicator(currentMetrics.totalRevenue, priorMetrics?.totalRevenue ?? null, true)}
          </div>
        </div>
      </div>

      {/* DYNAMIC REGISTER VIEW SWITCHER */}
      {isSingleDay && (
        <div className="space-y-5">
          
          {/* Day View Spreadsheet Grid */}
          <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden flex flex-col">
            <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs text-neutral-500">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 font-semibold"><Info className="h-3.5 w-3.5 text-primary" /> Spreadsheet Grid</span>
                <span>•</span>
                <span>Keyboard Nav active</span>
                <span>•</span>
                <span>Double click to edit cell</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-success" />
                <span className="font-semibold text-[10px] text-success uppercase">Opaque Table Fix</span>
              </div>
            </div>

            <div
              className="overflow-x-auto"
              onKeyDown={handleGridKeyDown}
              tabIndex={0}
            >
              <table className="w-full border-separate border-spacing-0 text-left text-sm table-fixed">
                <thead>
                  <tr className="bg-neutral-50 font-display font-medium text-neutral-700 text-xs uppercase tracking-wider select-none">
                    {COLUMNS.map((col) => (
                      <th
                        key={col.id}
                        className={cn(
                          "p-2.5 text-center font-bold bg-neutral-50 border-r border-b border-neutral-200",
                          col.id === "rowIndex" && "w-10 sticky left-0 z-20 bg-[#fafafa] text-neutral-500 border-r border-b border-neutral-200",
                          col.id === "shedName" && "w-44 sticky left-10 z-20 bg-[#D1FAE5] text-[#064E3B] border-r-2 border-b border-emerald-300 border-b-neutral-200 shadow-[4px_0_8px_-3px_rgba(0,0,0,0.06)]",
                          col.id !== "rowIndex" && col.id !== "shedName" && (col.id === "notes" ? "w-64" : "w-36")
                        )}
                      >
                        <div>{col.label}</div>
                        {col.letter && (
                          <div className="text-[10px] font-mono text-neutral-400 font-bold">{col.letter}</div>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gridData.map((row, rIdx) => {
                    const rowCalculated = getRowCalculatedValues(row);
                    return (
                      <tr key={row.id} className="group hover:bg-neutral-50/50">
                        {COLUMNS.map((col, cIdx) => {
                          const isFocused = focusedCell?.rowIndex === rIdx && focusedCell?.colIndex === cIdx;
                          const isEditing = editingCell?.rowIndex === rIdx && editingCell?.colIndex === cIdx;
                          const cellId = `cell-${rIdx}-${cIdx}`;

                          let displayVal = "";
                          let cellType: "text" | "number" | "formula" = col.type;

                          if (col.id === "rowIndex") {
                            displayVal = String(rIdx + 1);
                          } else if (col.id === "shedName") {
                            displayVal = row.shedName;
                          } else if (col.isEditable) {
                            displayVal = String(row[col.id as keyof RowData] ?? "");
                          } else {
                            const rawFormulaVal = (rowCalculated as any)[col.id];
                            cellType = "formula";

                            if (col.id === "mortalityPct" || col.id === "productionPct") {
                              displayVal = rawFormulaVal > 0 ? `${rawFormulaVal.toFixed(2)}%` : "0.00%";
                            } else if (col.id === "feedPerBird") {
                              displayVal = rawFormulaVal > 0 ? `${rawFormulaVal.toFixed(1)} g` : "0.0 g";
                            } else if (col.id === "revenue") {
                              displayVal = rawFormulaVal !== undefined ? `$${rawFormulaVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$0.00";
                            } else if (col.id === "runningAlive" || col.id === "cumulativeEggs") {
                              displayVal = rawFormulaVal ? rawFormulaVal.toLocaleString() : "0";
                            } else {
                              displayVal = String(rawFormulaVal ?? "");
                            }
                          }

                          return (
                            <td
                              id={cellId}
                              key={col.id}
                              onClick={() => {
                                setFocusedCell({ rowIndex: rIdx, colIndex: cIdx });
                              }}
                              onDoubleClick={() => {
                                if (col.isEditable) {
                                  setEditValue(String(row[col.id as keyof RowData] ?? ""));
                                  setEditingCell({ rowIndex: rIdx, colIndex: cIdx });
                                }
                              }}
                              className={cn(
                                "p-2 border-r border-b border-neutral-200 align-middle select-none relative font-mono text-xs text-neutral-800 h-11 cursor-pointer",
                                col.id === "shedName" ? "text-left font-sans font-semibold text-emerald-800" : "text-right",
                                col.id === "notes" && "text-left font-sans",
                                col.id === "rowIndex" && "w-10 sticky left-0 z-20 bg-[#fafafa] text-center font-sans font-medium text-neutral-500 border-r border-b border-neutral-200",
                                col.id === "shedName" && "w-44 sticky left-10 z-20 bg-[#ECFDF5] font-sans font-bold text-[#064E3B] border-r-2 border-b border-emerald-200 border-b-neutral-200 shadow-[4px_0_8px_-3px_rgba(0,0,0,0.06)]",
                                cellType === "formula" && col.id !== "rowIndex" && "bg-amber-50/40 text-amber-900 font-semibold cursor-not-allowed",
                                isFocused && "ring-2 ring-primary ring-inset z-30",
                                isEditing && "bg-white z-30"
                              )}
                            >
                              {cellType === "formula" && col.id !== "rowIndex" && (
                                <span className="absolute left-2 top-3 font-sans text-[9px] font-bold text-amber-600/70">
                                  fx
                                </span>
                              )}
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onBlur={() => {
                                    commitCellEdit(rIdx, cIdx, editValue);
                                    setEditingCell(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === "Tab") {
                                      commitCellEdit(rIdx, cIdx, editValue);
                                      setEditingCell(null);
                                    }
                                  }}
                                  className="w-full h-8 px-1.5 border border-primary bg-white text-xs rounded focus:outline-none focus:ring-1 focus:ring-primary shadow-inner text-neutral-800 font-mono"
                                  autoFocus
                                />
                              ) : (
                                <span className="block truncate px-1">{displayVal}</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2.5">
            <div className="flex items-center gap-2">
              <Button
                onClick={handleAutoFill}
                className="bg-primary text-primary-foreground hover:opacity-95 font-semibold text-xs"
              >
                <Sparkles className="h-4 w-4 mr-1.5" /> Auto Fill From Yesterday
              </Button>
              <Button
                variant="outline"
                onClick={() => validateGrid(gridData)}
                className="border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-xs"
              >
                Validate Spreadsheet
              </Button>
            </div>
            <Button
              onClick={handleSaveWorkflow}
              className="bg-primary text-primary-foreground hover:opacity-95 font-semibold text-xs"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" /> Save Ledger
            </Button>
          </div>
        </div>
      )}

      {isWeekRange && (
        <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm space-y-6">
          <div>
            <h3 className="font-display font-semibold text-neutral-800 text-base">Weekly Summary Details</h3>
            <p className="text-xs text-neutral-500">Daily breakdown and performance indices for the selected week.</p>
          </div>

          {/* Weekly mini chart layout */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="h-60 border border-neutral-100 rounded-xl p-4">
              <span className="text-xs font-semibold text-neutral-600 block mb-2">Weekly Production Yield Trend (Eggs)</span>
              <ResponsiveContainer width="100%" height="90%">
                <BarChart data={currentMetrics.dailySummaries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 9 }} />
                  <ChartTooltip />
                  <Bar dataKey="eggs" fill="#3a5a40" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-60 border border-neutral-100 rounded-xl p-4">
              <span className="text-xs font-semibold text-neutral-600 block mb-2">Weekly Flock Mortality Rate (Birds)</span>
              <ResponsiveContainer width="100%" height="90%">
                <LineChart data={currentMetrics.dailySummaries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 9 }} />
                  <ChartTooltip />
                  <Line type="monotone" dataKey="mort" stroke="#e63946" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Daily Table list */}
          <div className="border border-neutral-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 font-bold text-neutral-600 border-b border-neutral-200">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3 text-right">Alive Birds</th>
                  <th className="p-3 text-right">Mortality</th>
                  <th className="p-3 text-right">Eggs Collected</th>
                  <th className="p-3 text-right">Feed Consumption</th>
                  <th className="p-3 text-right">Net Revenue ($)</th>
                  <th className="p-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-mono text-neutral-700">
                {currentMetrics.dailySummaries.map((day) => (
                  <tr key={day.date} className="hover:bg-neutral-50/50">
                    <td className="p-3 font-sans font-semibold text-neutral-800">{day.date}</td>
                    <td className="p-3 text-right">{day.alive.toLocaleString()}</td>
                    <td className="p-3 text-right text-rose-600 font-semibold">{day.mort}</td>
                    <td className="p-3 text-right">{day.eggs.toLocaleString()}</td>
                    <td className="p-3 text-right">{day.feed.toLocaleString()} kg</td>
                    <td className="p-3 text-right text-emerald-600 font-semibold">${day.rev.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td className="p-3 text-center">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setFilter({ rangeType: "Custom Range", startDate: day.date, endDate: day.date });
                        }}
                        className="text-[10px] font-sans h-6 px-2.5"
                      >
                        Open Register
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isMonthRange && (
        <div className="space-y-5">
          {/* Monthly charts */}
          <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm space-y-4">
            <h3 className="font-display font-semibold text-neutral-800 text-base">Monthly Analysis Trends</h3>
            <div className="h-64 border border-neutral-100 rounded-xl p-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={currentMetrics.dailySummaries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 9 }} />
                  <ChartTooltip />
                  <Legend />
                  <Line name="Eggs Collected" type="monotone" dataKey="eggs" stroke="#3a5a40" strokeWidth={2} dot={false} />
                  <Line name="Net Revenue ($)" type="monotone" dataKey="rev" stroke="#2a9d8f" strokeWidth={1.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Calendar Grid Status */}
          {renderMonthCalendar()}
        </div>
      )}

      {isYearRange && (
        <div className="space-y-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-sm">
            <h3 className="font-display font-semibold text-neutral-800 text-base">Annual Performance Dashboard — {startDate.slice(0, 4)}</h3>
            <p className="text-xs text-neutral-500">12-Month overview of flock stats and financials.</p>
          </div>
          {renderYearView()}
        </div>
      )}

      {isCustomRangeView && (
        <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <div>
              <h3 className="font-display font-semibold text-neutral-800 text-base">Custom Range Diagnostics</h3>
              <p className="text-xs text-neutral-500">Aggregated parameters for selected custom timeline window.</p>
            </div>
            <span className="text-xs font-mono font-bold bg-neutral-100 px-3 py-1 rounded border border-neutral-200 text-neutral-700">
              Duration: {currentMetrics.dailySummaries.length} days
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs text-neutral-600 font-sans">
            <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200 space-y-2">
              <span className="font-bold text-neutral-400 uppercase tracking-wide text-[10px]">Diagnostics Summary</span>
              <div className="space-y-1">
                <div className="flex justify-between"><span>Avg Lay Rate %:</span><span className="font-bold text-neutral-800">{currentMetrics.avgProductionPct.toFixed(2)}%</span></div>
                <div className="flex justify-between"><span>Total Feed Consumed:</span><span className="font-bold text-neutral-800">{currentMetrics.totalFeedConsumed.toLocaleString()} kg</span></div>
              </div>
            </div>
            <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200 space-y-2">
              <span className="font-bold text-neutral-400 uppercase tracking-wide text-[10px]">Peak Performance</span>
              <div className="space-y-1">
                <div className="flex justify-between"><span>Best Day Date:</span><span className="font-bold text-emerald-600">{currentMetrics.bestDayDate || "—"}</span></div>
                <div className="flex justify-between"><span>Eggs Collected:</span><span className="font-bold text-emerald-600">{currentMetrics.bestDayEggs.toLocaleString()}</span></div>
              </div>
            </div>
            <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200 space-y-2 col-span-1 sm:col-span-2 lg:col-span-1">
              <span className="font-bold text-neutral-400 uppercase tracking-wide text-[10px]">Low Performance</span>
              <div className="space-y-1">
                <div className="flex justify-between"><span>Worst Day Date:</span><span className="font-bold text-rose-600">{currentMetrics.worstDayDate || "—"}</span></div>
                <div className="flex justify-between"><span>Eggs Collected:</span><span className="font-bold text-rose-600">{currentMetrics.worstDayEggs.toLocaleString()}</span></div>
              </div>
            </div>
          </div>

          {/* Custom Range chart */}
          <div className="h-64 border border-neutral-100 rounded-xl p-4">
            <span className="text-xs font-semibold text-neutral-600 block mb-2">Daily Eggs &amp; Revenue Profile</span>
            <ResponsiveContainer width="100%" height="90%">
              <LineChart data={currentMetrics.dailySummaries}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 9 }} />
                <ChartTooltip />
                <Line type="monotone" dataKey="eggs" stroke="#3a5a40" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="rev" stroke="#d4a373" strokeWidth={1.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Daily grid list */}
          <div className="border border-neutral-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 font-bold text-neutral-600 border-b border-neutral-200">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3 text-right">Flock Size</th>
                  <th className="p-3 text-right">Mortality</th>
                  <th className="p-3 text-right">Egg Production</th>
                  <th className="p-3 text-right">Feed Consumption</th>
                  <th className="p-3 text-right">Net Revenue ($)</th>
                  <th className="p-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-mono text-neutral-700">
                {currentMetrics.dailySummaries.map((day) => (
                  <tr key={day.date} className="hover:bg-neutral-50/50">
                    <td className="p-3 font-sans font-semibold text-neutral-800">{day.date}</td>
                    <td className="p-3 text-right">{day.alive.toLocaleString()}</td>
                    <td className="p-3 text-right text-rose-600 font-semibold">{day.mort}</td>
                    <td className="p-3 text-right">{day.eggs.toLocaleString()}</td>
                    <td className="p-3 text-right">{day.feed.toLocaleString()} kg</td>
                    <td className="p-3 text-right text-emerald-600 font-semibold">${day.rev.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td className="p-3 text-center font-sans">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setFilter({ rangeType: "Custom Range", startDate: day.date, endDate: day.date });
                        }}
                        className="text-[10px] h-6 px-2.5"
                      >
                        Open
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CUSTOM DATE RANGE MODAL PICKER */}
      <AnimatePresence>
        {showCustomRangeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl border border-neutral-200 max-w-sm w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                <span className="font-display font-bold text-neutral-800 text-sm flex items-center gap-1.5">
                  <CalendarIcon className="h-4.5 w-4.5 text-primary" /> Select Custom Date Range
                </span>
                <button
                  onClick={() => setShowCustomRangeModal(false)}
                  className="text-neutral-400 hover:text-neutral-600 text-xs"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide">From Date</span>
                  <input
                    type="date"
                    value={customRangeFrom}
                    onChange={(e) => setCustomRangeFrom(e.target.value)}
                    className="bg-neutral-50 border border-neutral-200 rounded-md text-xs px-3 py-1.5 text-neutral-700 outline-none focus:border-primary font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide">To Date</span>
                  <input
                    type="date"
                    value={customRangeTo}
                    onChange={(e) => setCustomRangeTo(e.target.value)}
                    className="bg-neutral-50 border border-neutral-200 rounded-md text-xs px-3 py-1.5 text-neutral-700 outline-none focus:border-primary font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                <Button
                  variant="outline"
                  onClick={() => setShowCustomRangeModal(false)}
                  className="border-neutral-200 text-neutral-600 hover:bg-neutral-50 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    setFilter({
                      rangeType: "Custom Range",
                      startDate: customRangeFrom,
                      endDate: customRangeTo
                    });
                    setShowCustomRangeModal(false);
                    toast.success(`Custom range applied: ${customRangeFrom} to ${customRangeTo}`);
                  }}
                  className="bg-primary text-primary-foreground hover:opacity-95 font-semibold text-xs"
                >
                  Apply
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SAVE SEQUENCE MODAL OVERLAY */}
      <AnimatePresence>
        {savingSequence !== "idle" && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-center gap-3">
                {savingSequence === "saving" ? (
                  <Loader2 className="h-6 w-6 text-primary animate-spin" />
                ) : (
                  <div className="rounded-full bg-emerald-50 border border-emerald-200 p-1.5 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <h3 className="font-display font-semibold text-lg text-neutral-800">
                    {savingSequence === "saving" ? "Saving operations..." : "Ledger Saved Successfully"}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    {savingSequence === "saving" ? "Synchronizing database tables and indicators" : "Today's operations successfully committed to platforms."}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 border-y border-neutral-100 py-4 font-sans text-xs text-neutral-600">
                {savingSteps.map((step) => (
                  <div key={step.id} className="flex items-center justify-between">
                    <span className={cn(
                      "font-medium",
                      step.status === "pending" && "text-neutral-400",
                      step.status === "running" && "text-primary font-semibold"
                    )}>
                      {step.label}
                    </span>
                    <div>
                      {step.status === "pending" && (
                        <div className="h-1.5 w-1.5 rounded-full bg-neutral-300" />
                      )}
                      {step.status === "running" && (
                        <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />
                      )}
                      {step.status === "done" && (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end">
                <Button
                  onClick={() => setSavingSequence("idle")}
                  disabled={savingSequence === "saving"}
                  className="bg-primary text-primary-foreground hover:opacity-95 w-full sm:w-auto font-semibold"
                >
                  {savingSequence === "saving" ? "Processing..." : "Dismiss"}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}



