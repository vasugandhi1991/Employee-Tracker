import type { Tabs } from "./sheet.ts";

// Invented people only: this file is in git. 46388 is 1 January 2027, a Friday.
export const make = (): Tabs => ({
  Employees: [["Emp Name", "Department", "Designation", "Gmail ID", "Reports to", "Access Level", "Employee ID", "Manager ID", "Left on"],
    ["Fay Founder", "ALL", "FOUNDER", "fay@example.com", "NA", "Admin", "fay"], ["Asha Rao", "SALES", "LEAD", "asha@example.com", "FAY", "MANAGER", "asha", "fay"],
    ["Ben Roy", "sales", "", "ben@example.com", "ASHA", "EMPLOYEE", "ben", "asha", 46400], ["Tia Sen", "LAB", "", "tia@example.com", "FAY", "EMPLOYEE", "tia", "fay"]],
  Departments: [["Department", "Display name", "Removed on"], ["SALES", "Sales"], ["LAB", "Lab"]],
  Projects: [["Project ID", "Project name", "Departments", "Removed on"], ["acme", "Acme", "SALES, LAB"], ["old", "Old one", "SALES", 46300]],
  Outputs: [["Output ID", "Department", "Output name", "Output type", "Brand", "Added by", "Removed on"], ["S1", "SALES", "Calls made", "Calls made"], ["S2", "SALES", "Acme reels", "Reels", "Acme"], ["L1", "LAB", "Calls made", "Calls made"], ["S3", "SALES", "Faxes sent", "Faxes sent", "", "", 46300]],
  Tasks: [["Task ID", "Employee ID", "Project ID", "Task name", "Added by", "Removed on"], ["asha-01", "asha", "acme", "Selling"], ["asha-02", "asha", "acme", "Admin"], ["ben-01", "ben", "acme", "Selling", "", 46395]],
  "Task Outputs": [["Task ID", "Output ID", "Task name", "Output name"], ["asha-01", "S1"], ["asha-01", "S2"]],
  "Task Targets": [["Task ID", "Starts from", "Hours on a full day", "Based on", "Updated by"], ["asha-01", 46419, 5], ["asha-01", 46388, 6], ["asha-02", 46402, 2]],
  "Working Hours": [["Employee ID", "Starts from", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Week total", "Updated by"], ["asha", 46388, 8, 8, 8, 8, 8, 4, "", 44], ["ben", "01 Jan 2027", 8, 8, 8, 8, 8, 0, 0, 40]],
  "Day Status": [["Day ID", "Date", "Employee ID", "Employee", "Day type", "Lunch hours", "Remarks", "Improvement areas", "Submitted at", "Unlocked", "Updated at", "Updated by", "Punch in", "Punch out"], ["d1", 46391, "asha", "", "Working", 1, "Busy", "", "2027-01-04T12:00:00Z", "Yes"], ["d2", 46392, "asha", "", "leave", 0, "", "", "2027-01-05T12:00:00Z"]],
  "Time Log": [["Entry ID", "Date", "Employee ID", "Employee", "Project", "Task ID", "Task", "Hours", "Updated at", "Updated by", "Note"], ["t1", 46391, "asha", "", "", "asha-01", "", 3], ["t1", 46391, "asha", "", "", "asha-01", "", 5.5]],
  "Output Log": [["Entry ID", "Date", "Employee ID", "Employee", "Project", "Task ID", "Task", "Output ID", "Output", "Quantity", "Note", "Updated at", "Updated by"], ["o1", 46391, "asha", "", "", "asha-01", "", "S1", "", 4], ["o1", 46391, "asha", "", "", "asha-01", "", "S1", "", 7], ["o2", 46391, "asha", "", "", "asha-01", "", "", "", "", "Slow day"]],
  "Project Goals": [["Month", "Project ID", "Project", "Output type", "Goal", "Updated at", "Updated by"], [46388, "acme", "Acme", "Reels", 12], [46388, "acme", "Acme", "Calls made", 40]],
  "Change Log": [["Changed at", "Changed by", "Employee ID", "For date", "What changed", "Before", "After"]],
  Settings: [["Setting", "Value"], ["First day tracked", 46388], ["Timezone", "Asia/Kolkata"], ["Default lunch hours", 0.5], ["Days back an employee can edit", 2], ["Behind target below", "80%"], ["Managers can edit team hours", "No"]],
});
