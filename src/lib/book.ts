export interface BookText {
  x: number; y: number; w: number; h: number; text: string;
  size: number; color: string; bold: boolean; italic?: boolean;
  runs?: { text: string; bold: boolean }[];
}
export interface BookImage { x: number; y: number; w: number; h: number; url: string; alt: string }
export interface BookRule { x: number; y: number; w: number; h: number; color: string; dotted?: boolean }
export interface BookContentsLine { x: number; y: number; w: number; titleX: number; number: string; title: string; page: number; bold: boolean; size: number; color: string }
export interface BookTableCellStyle {
  background: string;
  color: string;
  bold: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  valign?: 'top' | 'middle' | 'bottom';
}
export interface BookTable {
  x: number; y: number; w: number; h: number; rows: string[][]; columnWidths: number[];
  rowHeights?: number[]; styles?: BookTableCellStyle[][]; fontSize?: number;
  rowSpans?: number[][];
  /** Set by the source review: cells carry <b>/<i>/<u> emphasis and original line breaks. */
  rich?: boolean;
}
export interface BookPage { number: number; width: number; height: number; texts: BookText[]; images: BookImage[]; rules: BookRule[]; tables: BookTable[]; contentsLines?: BookContentsLine[]; footerShift?: number }
export const TOTAL_PAGES = 204;
export const PAGE_NUMBERS = Array.from({ length: TOTAL_PAGES }, (_, index) => index + 1);
export const COVER_PAGE: BookPage = { number: 1, width: 1489, height: 2105, texts: [], images: [], rules: [], tables: [] };
export const contents = [
  { number: '1', title: 'Introduction', page: 8, children: [{title:'Purpose of this document',page:8},{title:'TMS2 Overview',page:8},{title:'Document Audience',page:8},{title:'How to use the Guide',page:9}] },
  { number: '2', title: 'Market Models and Configuration Approach', page: 11, children: [{title:'Supported Market Models in TMS2',page:11},{title:'Choosing the Right Model',page:14},{title:'Onboarding Steps per Market Model',page:15}] },
  { number: '3', title: 'Common Features & Terminology', page: 17, children: [{title:'Maker & Checker Users',page:17},{title:'Pending & Approved Lists',page:18},{title:'Search, Filter & Sort',page:19},{title:'Mass & Single Approval/Rejection',page:20}] },
  { number: '4', title: 'Access & Login', page: 21, children: [{title:'Login',page:22},{title:'Forget Password',page:23},{title:'Logout',page:24}] },
  { number: '5', title: 'Dashboard', page: 25, children: [] },
  { number: '6', title: 'Configuration', page: 27, children: [{title:'Device Type',page:28},{title:'Device Model',page:29},{title:'Country',page:30},{title:'Region',page:31},{title:'City',page:32}] },
  { number: '7', title: 'Parameters', page: 33, children: [{title:'Supported Card Scheme',page:34},{title:'Card Group Configuration',page:45},{title:'EMV Terminal Data',page:51},{title:'EMV Group Configuration',page:53},{title:'Terminal Parameters',page:59},{title:'Parameter View',page:68}] },
  { number: '8', title: 'Onboarding', page: 69, children: [{title:'Merchant Category',page:70},{title:'Merchant Group',page:71},{title:'Merchant',page:80},{title:'Store',page:99},{title:'Department',page:116},{title:'Terminal',page:133},{title:'Parameter Mapping',page:152}] },
  { number: '9', title: 'Reports', page: 158, children: [{title:'Available Reports',page:158},{title:'Download Report',page:162}] },
  { number: '10', title: 'POS Monitoring', page: 163, children: [{title:'Monitoring Tiles View',page:163},{title:'Ticketing Screen',page:166},{title:'Manual Ticketing Screen',page:172},{title:'Fault Monitoring',page:180},{title:'POI Terminal Locator',page:181}] },
  { number: 'A', title: 'Appendix', page: 182, children: [{title:'Fields Reference',page:182},{title:'User Access Matrix',page:200},{title:'User Access Form & Standards',page:203}] },
];
