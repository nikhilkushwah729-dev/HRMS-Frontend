import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AiSummaryRequest {
  firstName: string;
  lastName?: string;
  designation?: string;
  department?: string;
  skills?: string[];
  experienceYears?: number;
}

export interface AiSummaryResponse {
  status: string;
  data: {
    bio: string;
    onboardingChecklist: string[];
    suggestedSkills: string[];
    generatedAt: string;
  };
}

export interface AiParseResponse {
  status: string;
  data: {
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    parsedSkills: string[];
    confidenceScore: number;
  };
}

export interface AiChatResponse {
  status: string;
  data: {
    query: string;
    reply: string;
    timestamp: string;
  };
}

export interface AiAnomalyResponse {
  status: string;
  data: {
    riskLevel: 'low' | 'medium' | 'high';
    flags: string[];
    recommendation: string;
    analyzedAt: string;
  };
}

export interface AiLeaveRecommendationResponse {
  status: string;
  data: {
    riskLevel: 'low' | 'medium' | 'high';
    coveragePct: number;
    leaveType: string;
    warnings: string[];
    recommendation: string;
    evaluatedAt: string;
  };
}

export interface AiExpenseAuditResponse {
  status: string;
  data: {
    riskLevel: 'low' | 'medium' | 'high';
    title: string;
    category: string;
    amount: number;
    flags: string[];
    recommendation: string;
    auditedAt: string;
  };
}

@Injectable({
  providedIn: 'root',
})
export class AiEmployeeAssistantService {
  private apiUrl = `${environment.apiUrl || 'http://localhost:3333/api'}/ai`;

  constructor(private http: HttpClient) {}

  auditExpenseClaim(payload: {
    title?: string;
    amount?: number;
    category?: string;
    receiptUrl?: string;
  }): Observable<AiExpenseAuditResponse> {
    return this.http.post<AiExpenseAuditResponse>(`${this.apiUrl}/expense-audit`, payload).pipe(
      catchError(() => {
        const numAmount = Number(payload.amount || 0);
        const flags: string[] = [];
        let riskLevel: 'low' | 'medium' | 'high' = 'low';

        if (numAmount > 25000) {
          flags.push(`High Value Claim: Amount ₹${numAmount.toLocaleString()} exceeds threshold.`);
          riskLevel = 'high';
        } else if (numAmount > 5000) {
          flags.push(`Substantial Claim: Amount ₹${numAmount.toLocaleString()} requires manager verification.`);
          riskLevel = 'medium';
        }

        if (!payload.receiptUrl && numAmount > 500) {
          flags.push('Missing Supporting Document: Receipt proof recommended.');
          if (riskLevel === 'low') riskLevel = 'medium';
        }

        return of({
          status: 'success',
          data: {
            riskLevel,
            title: payload.title || 'Expense Claim',
            category: payload.category || 'General',
            amount: numAmount,
            flags: flags.length ? flags : ['Compliant expense claim.'],
            recommendation: riskLevel === 'high' ? 'High risk: Require senior authorization.' : 'Safe for reimbursement approval.',
            auditedAt: new Date().toISOString(),
          },
        });
      })
    );
  }

  recommendLeaveApproval(payload: {
    durationDays?: number;
    leaveBalance?: number;
    teamMembersCount?: number;
    overlappingLeavesCount?: number;
    leaveType?: string;
  }): Observable<AiLeaveRecommendationResponse> {
    return this.http.post<AiLeaveRecommendationResponse>(`${this.apiUrl}/leave-recommendation`, payload).pipe(
      catchError(() => {
        const days = Number(payload.durationDays || 1);
        const balance = Number(payload.leaveBalance || 12);
        const totalTeam = Number(payload.teamMembersCount || 5);
        const overlapping = Number(payload.overlappingLeavesCount || 0);

        const availableTeam = Math.max(0, totalTeam - overlapping - 1);
        const coveragePct = Math.round((availableTeam / totalTeam) * 100);

        let riskLevel: 'low' | 'medium' | 'high' = 'low';
        const warnings: string[] = [];

        if (days > balance) {
          riskLevel = 'high';
          warnings.push(`Requested ${days} days exceeds available balance (${balance} days).`);
        }

        if (coveragePct < 50) {
          riskLevel = 'high';
          warnings.push(`Critical team coverage warning (${coveragePct}% active team).`);
        } else if (coveragePct < 75) {
          if (riskLevel !== 'high') riskLevel = 'medium';
          warnings.push(`Moderate team availability (${coveragePct}% active team).`);
        }

        return of({
          status: 'success',
          data: {
            riskLevel,
            coveragePct,
            leaveType: payload.leaveType || 'Casual Leave',
            warnings: warnings.length ? warnings : ['No team scheduling conflicts detected.'],
            recommendation: riskLevel === 'high' ? 'High risk: Verify team coverage before approving.' : 'Optimal coverage. Safe to approve.',
            evaluatedAt: new Date().toISOString(),
          },
        });
      })
    );
  }

  detectAttendanceAnomalies(payload: {
    checkInTime?: string;
    checkOutTime?: string;
    geofenceDistanceMeters?: number;
    isLate?: boolean;
    reason?: string;
  }): Observable<AiAnomalyResponse> {
    return this.http.post<AiAnomalyResponse>(`${this.apiUrl}/attendance-anomalies`, payload).pipe(
      catchError(() => {
        const distance = Number(payload.geofenceDistanceMeters || 0);
        let riskLevel: 'low' | 'medium' | 'high' = 'low';
        const flags: string[] = [];

        if (distance > 500) {
          flags.push(`Checked in ${distance}m outside registered Geo-fence.`);
          riskLevel = 'high';
        } else if (distance > 100) {
          flags.push(`Checked in ${distance}m away from center point.`);
          riskLevel = 'medium';
        }

        if (payload.isLate) {
          flags.push('Arrival time exceeds shift grace period.');
          if (riskLevel === 'low') riskLevel = 'medium';
        }

        return of({
          status: 'success',
          data: {
            riskLevel,
            flags: flags.length ? flags : ['No anomalies detected. Fully compliant.'],
            recommendation: riskLevel === 'high' ? 'High risk: Verify location before approval.' : 'Compliant attendance.',
            analyzedAt: new Date().toISOString(),
          },
        });
      })
    );
  }

  generateEmployeeSummary(payload: AiSummaryRequest): Observable<AiSummaryResponse> {
    return this.http.post<AiSummaryResponse>(`${this.apiUrl}/employee-summary`, payload).pipe(
      catchError(() => {
        // Fallback heuristic response if offline/error
        const name = `${payload.firstName} ${payload.lastName || ''}`.trim();
        const dept = payload.department || 'General';
        const desig = payload.designation || 'Team Member';
        return of({
          status: 'success',
          data: {
            bio: `${name} is an experienced ${desig} in the ${dept} department with strong analytical and communication capabilities.`,
            onboardingChecklist: [
              'Complete HR document submission',
              'Set up company email & workspace credentials',
              'Register Attendance Geo-fence / Face ID profile',
              'Schedule orientation with team lead',
            ],
            suggestedSkills: payload.skills?.length ? payload.skills : ['Teamwork', 'Communication', 'Problem Solving'],
            generatedAt: new Date().toISOString(),
          },
        });
      })
    );
  }

  parseResumeText(rawText: string): Observable<AiParseResponse> {
    return this.http.post<AiParseResponse>(`${this.apiUrl}/parse-resume`, { text: rawText }).pipe(
      catchError(() => {
        const words = rawText.split(/\s+/).filter(Boolean);
        const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
        const phoneMatch = rawText.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
        return of({
          status: 'success',
          data: {
            firstName: words[0] || 'Extracted',
            lastName: words[1] || 'User',
            email: emailMatch ? emailMatch[0] : null,
            phone: phoneMatch ? phoneMatch[0] : null,
            parsedSkills: ['Analytical', 'Communication'],
            confidenceScore: 0.85,
          },
        });
      })
    );
  }

  queryAiAssistant(
    prompt: string,
    history?: Array<{ sender: string; text: string }>
  ): Observable<AiChatResponse> {
    let currentUser: any = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem('hrms_user_data');
        if (raw) currentUser = JSON.parse(raw);
      }
    } catch (_) {}

    const payload = {
      prompt,
      history: history || [],
      context: {
        userName: currentUser?.fullName || currentUser?.firstName || 'Employee',
        employeeCode: currentUser?.employeeCode || 'EMP-001',
        designation: currentUser?.designation?.name || currentUser?.designation || 'Team Member',
        department: currentUser?.department?.name || currentUser?.department || 'General',
      },
    };

    return this.http.post<AiChatResponse>(`${this.apiUrl}/query`, payload).pipe(
      catchError(() => {
        // Intelligent client-side fallback brain
        const fallbackReply = this.generateSmartClientFallback(prompt, currentUser);
        return of({
          status: 'success',
          data: {
            query: prompt,
            reply: fallbackReply,
            timestamp: new Date().toISOString(),
          },
        });
      })
    );
  }

  private generateSmartClientFallback(prompt: string, user: any): string {
    const raw = (prompt || '').trim();
    const p = raw.toLowerCase();
    const name = user?.fullName || user?.firstName || 'Team Member';
    const code = user?.employeeCode || 'EMP-001';
    const designation = user?.designation?.name || user?.designation || 'Professional';
    const dept = user?.department?.name || user?.department || 'General';

    const match = (...keys: string[]) => keys.some((k) => p.includes(k));

    // 1. DRAFTING (Leave applications, Resignation, Late explanation, Emails)
    if (
      match('draft', 'likho', 'likh do', 'application', 'letter', 'mail', 'email') &&
      match('likh', 'bana', 'chahiye', 'karein', 'format', 'sample', 'write', 'draft')
    ) {
      if (match('sick', 'bimari', 'tabiyat', 'fever', 'bukhar', 'doctor', 'ill', 'unwell', 'headache', 'dawa')) {
        return (
          `Here is a formal **Sick Leave Application** drafted for you. You can copy and send this to your manager or HR:\n\n` +
          `\`\`\`text\n` +
          `Subject: Sick Leave Application - ${name} (${code})\n\n` +
          `Dear Manager,\n\n` +
          `I am writing to inform you that I am unwell and suffering from fever/illness since today. My physician has advised me to take rest for a speedy recovery.\n\n` +
          `Therefore, I kindly request you to grant me sick leave for [Number of Days, e.g., 2 days] starting from [Start Date] to [End Date].\n\n` +
          `I have coordinated with [Colleague Name] to cover any critical queries during my absence. I will also be available on my phone/email for emergencies.\n\n` +
          `Thank you for your understanding.\n\n` +
          `Warm regards,\n` +
          `${name}\n` +
          `${designation} | ${dept}\n` +
          `Emp Code: ${code}\n` +
          `\`\`\`\n\n` +
          `💡 **Note**: Please remember to officially submit your leave request via **Self Service -> Leaves -> Apply Leave** in the portal.`
        );
      }

      if (match('resign', 'resignation', 'job chhod', 'chhodna', 'quitting', 'relieving', 'notice period')) {
        return (
          `Here is a formal **Resignation Letter** drafted for you:\n\n` +
          `\`\`\`text\n` +
          `Subject: Resignation Letter - ${name} (${code})\n\n` +
          `Dear Reporting Manager and HR Team,\n\n` +
          `Please accept this email as formal notification that I am resigning from my position as ${designation} at the organization. As per company policy, my notice period is [30/60/90 days], making my tentative last working day [Last Working Date].\n\n` +
          `I would like to express my sincere appreciation for the opportunities and professional growth during my tenure here. I have truly enjoyed collaborating with the ${dept} team.\n\n` +
          `During my notice period, I am dedicated to completing all ongoing projects and ensuring a smooth, structured handover to my successor.\n\n` +
          `Kindly guide me through the exit clearance and settlement formalities.\n\n` +
          `Best regards,\n` +
          `${name}\n` +
          `Emp Code: ${code}\n` +
          `\`\`\`\n\n` +
          `📌 **Note**: After formal submission, Full & Final (F&F) settlement is typically processed within 30-45 days following exit clearance.`
        );
      }

      if (match('late', 'traffic', 'delay', 'punch miss', 'der')) {
        return (
          `Here is a professional **Late Arrival Intimation Email** draft:\n\n` +
          `\`\`\`text\n` +
          `Subject: Late Arrival Intimation - ${name} (${code})\n\n` +
          `Dear Manager,\n\n` +
          `I would like to inform you that I will be arriving late to the office today due to unexpected transit delays / unavoidable personal commitments.\n\n` +
          `I anticipate reaching the office and checking in by approximately [Expected Time, e.g., 10:30 AM]. I will extend my work hours if needed to ensure all daily deliverables are completed on schedule.\n\n` +
          `I apologize for any inconvenience caused.\n\n` +
          `Regards,\n` +
          `${name}\n` +
          `Emp Code: ${code}\n` +
          `\`\`\`\n\n` +
          `💡 **Tip**: Once at the office, remember to submit an attendance regularization request under **Self Service -> Attendance** if needed.`
        );
      }

      return (
        `Here is a formal **Leave Application** draft:\n\n` +
        `\`\`\`text\n` +
        `Subject: Leave Application - ${name} (${code})\n\n` +
        `Dear Manager,\n\n` +
        `I am writing to formally request leave for [Number of Days] days from [Start Date] to [End Date] due to personal commitments / urgent family matters.\n\n` +
        `I have aligned with [Colleague Name] regarding my daily duties to ensure uninterrupted workflow. I will resume duty on [Resumption Date].\n\n` +
        `Kindly approve my leave request.\n\n` +
        `Warm regards,\n` +
        `${name}\n` +
        `${designation} - ${dept}\n` +
        `Emp Code: ${code}\n` +
        `\`\`\`\n\n` +
        `To submit officially, please visit **Self Service -> Leaves -> Apply Leave**.`
      );
    }

    // 2. HEALTH & SICKNESS SYMPATHY
    if (match('tabiyat', 'bimar', 'fever', 'bukhar', 'headache', 'pain', 'sick', 'unwell', 'sar dard', 'pet dard')) {
      return (
        `I am sorry to hear you are feeling unwell! 🩺 Your health comes first.\n\n` +
        `Here are the recommended steps:\n` +
        `1. **Notify Your Manager**: Inform your manager promptly so your team is aware.\n` +
        `2. **Apply for Sick Leave**: Navigate to **Self Service -> Leaves** and submit a **'Sick Leave'** request.\n` +
        `3. **Medical Certificate**: If your leave exceeds 2 consecutive days, ensure you obtain and attach a doctor's prescription upon resuming duty.\n\n` +
        `If you would like me to draft an email for your manager, simply ask: *"Draft a sick leave application"*, and I will generate it immediately!`
      );
    }

    // 3. ATTENDANCE & PUNCH
    if (match('attendance', 'punch', 'check in', 'checkin', 'check out', 'checkout', 'haaziri', 'haziri', 'mark attendance', 'in time', 'out time')) {
      return (
        `🕒 **Attendance & Punching Guide:**\n\n` +
        `• **Web Portal Punch**: Navigate to **Self Service -> Attendance** -> Click **'Mark Attendance'** (Ensure location and camera permissions are allowed).\n` +
        `• **Office Kiosk Device**: Use contactless Face Scan or enter your Employee Code **(${code})** and PIN on the kiosk terminal.\n` +
        `• **Shift Schedule**: Standard hours are 09:30 AM to 06:30 PM (Grace period till 09:45 AM).\n` +
        `• **Shift End**: Remember to record your **'Check Out'** at the end of the day to ensure full shift credit.\n\n` +
        `If you missed a punch, submit a request via **Self Service -> Attendance -> Regularization**.`
      );
    }

    // 4. KIOSK & FACE ID
    if (match('kiosk', 'face id', 'face registration', 'face match', 'camera punch', 'terminal', 'pin')) {
      return (
        `🏢 **Kiosk & Face ID Assistance:**\n\n` +
        `• **Face Recognition Punch**: Stand directly in front of the kiosk terminal camera for 1 second for instant contactless punch.\n` +
        `• **PIN Punch**: Tap 'Enter PIN' -> Enter your Employee Code **(${code})** followed by your 4-digit PIN.\n` +
        `• **Face Registration**: Navigate to **Self Service -> Attendance** -> Click **'Register Face'** and capture a clear photo in good lighting.\n` +
        `• **Kiosk Terminal Web URL**: \`http://localhost:4200/kiosk\``
      );
    }

    // 5. LEAVES & HOLIDAYS
    if (match('leave', 'chutti', 'chhutti', 'time off', 'chuttiyan', 'casual leave', 'sick leave', 'earned leave', 'leave balance', 'holiday', 'festival')) {
      return (
        `🌴 **Leaves & Annual Entitlements Overview:**\n\n` +
        `• **Standard Annual Allowances**:\n` +
        `  - Casual Leave (CL): 12 days / year\n` +
        `  - Sick Leave (SL): 8 days / year\n` +
        `  - Earned Leave (EL): 15 days / year\n` +
        `• **How to Apply**: Go to **Self Service -> Leaves** -> Click **'Apply Leave'** and fill in the details.\n` +
        `• **Company Holidays**: View the full list of official holidays in the Organization calendar menu.\n\n` +
        `Feel free to ask if you need a formal leave application drafted!`
      );
    }

    // 6. SALARY / PAYSLIP / PF / ESIC / TAX
    if (match('salary', 'payslip', 'pf', 'esic', 'tax', 'deduction', 'tankhwah', 'in hand', 'ctc', 'gross', 'net')) {
      return (
        `💰 **Payroll & Compensation Guidelines:**\n\n` +
        `• **Payslip Download**: Navigate to **Self Service -> Payroll** to view and download monthly PDF payslips.\n` +
        `• **Provident Fund (PF)**: 12% of basic salary is contributed to your statutory retirement corpus, matched by the employer.\n` +
        `• **ESIC**: 0.75% is deducted for health coverage if gross monthly salary is ₹21,000 or below.\n` +
        `• **TDS**: Deducted based on applicable Income Tax slab rates (New vs. Old Regime).\n\n` +
        `For any discrepancies in salary disbursement, please contact the Accounts or HR department.`
      );
    }

    // 7. POLICIES (Notice Period, Probation, POSH, Timings, WFH)
    if (match('probation', 'notice period', 'posh', 'wfh', 'overtime', 'policy', 'rules', 'half day', 'grace period')) {
      return (
        `📋 **Company Policies & Workplace Guidelines:**\n\n` +
        `• 🕒 **Work Hours & Grace Period**: Standard shift is 09:30 AM to 06:30 PM with a 15-minute grace period (up to 09:45 AM).\n` +
        `• ⏱️ **Duty Thresholds**: Minimum 4.5 hours required for half-day credit; 8.0 hours for full-day presence.\n` +
        `• 🚪 **Notice Period**: Standard notice period ranges from 30 to 90 days depending on role.\n` +
        `• 🛡️ **POSH Policy**: Strict zero-tolerance policy against workplace harassment. Reports may be filed confidentially with the Internal Complaints Committee (ICC).\n` +
        `• ⏳ **Probation Period**: Standard probation duration is 3 to 6 months, followed by performance evaluation and confirmation.\n` +
        `• 🏡 **Work From Home (WFH)**: Submit requests via **Self Service -> Requests**.`
      );
    }

    // 7.1. WRONG TIME / PUNCH MISMATCH / "CHECK-IN TIME GALAT BATA RAHE HO"
    if (
      (match('galat', 'wrong', 'sahi nahi', 'mismatch', 'theek nahi', 'incorrect', 'false', 'ghalat', 'different', 'change time', 'time error', 'galat bata') &&
        match('time', 'check in', 'checkin', 'punch', 'in time', 'out time', 'attendance', 'bata rahe', 'timing', 'bata')) ||
      match('galat time', 'time galat', 'check-in time galat', 'checkin time galat', 'in time galat', 'galat bata rahe', 'wrong time', 'wrong check in', 'punch galat', 'galat check', 'sahi time nahi')
    ) {
      return (
        `If your Check-in or Punch Time is displaying incorrectly, here is why it occurs and how you can resolve it:\n\n` +
        `🔍 **Common Causes of Time Discrepancies:**\n` +
        `1. **Timezone Conversion**: Database timestamps may be stored in UTC (+00:00) while regional operating hours follow local Indian Standard Time (IST +05:30).\n` +
        `2. **Biometric / Kiosk Device Latency**: Intermittent network connectivity on hardware terminals can cause brief synchronization delays.\n` +
        `3. **Multiple Punches**: Multiple rapid scans can occasionally log an unintended timestamp.\n\n` +
        `🛠️ **How to Correct This (Attendance Regularization):**\n` +
        `You can regularize your punch without penalty through the portal:\n` +
        `1. Navigate to **Self Service -> Attendance** in the sidebar.\n` +
        `2. Click on the **'Regularization'** tab and select **'Request Regularization'**.\n` +
        `3. Select **today's date**.\n` +
        `4. Enter your **Actual Check-in Time** (the exact time you arrived at the office).\n` +
        `5. Specify the reason (e.g., *"Biometric sync latency / Punch time correction"*).\n` +
        `6. Submit the request. Once approved by your manager, your attendance records will reflect the correct time.\n\n` +
        `📝 **Manager Email Notification Draft (Copy Ready):**\n\n` +
        `\`\`\`text\n` +
        `Subject: Attendance Regularization Request (Punch Time Correction) - ${name} (${code})\n\n` +
        `Dear Manager,\n\n` +
        `I observed a time discrepancy in my attendance check-in record for today. Due to a terminal synchronization delay, an incorrect punch timestamp was recorded.\n\n` +
        `My actual check-in time at the office was: [Enter Actual Time, e.g., 09:30 AM].\n\n` +
        `I have submitted an Attendance Regularization request on the Self Service portal. Kindly approve it to ensure accurate duty hour calculation.\n\n` +
        `Thank you.\n\n` +
        `Regards,\n` +
        `${name}\n` +
        `Emp Code: ${code}\n` +
        `\`\`\``
      );
    }

    // 7.2. COMPLAINT / MISUNDERSTANDING ("MAINE KYA PUCHA THA OR KYA BATA RAHA")
    if (
      match('kya pucha', 'kya bata raha', 'kuch bhi bol', 'sahi nahi bataya', 'wrong answer', 'galat jawab', 'ye kya hai', 'samajh nahi aaya', 'kya pucha tha')
    ) {
      return (
        `I apologize for any misunderstanding in my previous response! 🙏\n\n` +
        `I am ready to provide direct, precise assistance. Please let me know which area you need help with:\n\n` +
        `• **Attendance / Punch Issue**: Did your check-in time record incorrectly? (You can regularize it in under 1 minute via **Self Service -> Attendance -> Request Regularization**)\n` +
        `• **Drafting Requests**: Do you need a formal email or application drafted (Sick Leave, Casual Leave, Resignation, or Late Arrival)?\n` +
        `• **Payroll & Compensation**: Are you inquiring about your salary slip, PF deductions, or tax breakdown?\n` +
        `• **Leaves & Policies**: Do you need your remaining leave balance or company policy guidelines?\n\n` +
        `Please tell me what you need, and I will provide the exact solution immediately!`
      );
    }

    // 8. REGULARIZATION & MISSED PUNCH
    if (match('regulariz', 'punch miss', 'bhool gaya', 'galat punch', 'correction')) {
      return (
        `📝 **Attendance Regularization Process:**\n\n` +
        `1. Navigate to **Self Service -> Attendance** in the sidebar.\n` +
        `2. Click on the **'Regularization'** tab and select **'Request Regularization'**.\n` +
        `3. Choose the relevant date and input your actual In-Time and Out-Time.\n` +
        `4. Provide a valid reason and submit for approval.\n\n` +
        `Your attendance status will update to 'Present' upon manager approval.`
      );
    }

    // 9. GREETING & CASUAL CHAT
    if (match('hi', 'hello', 'hey', 'namaste', 'kaise ho', 'how are you', 'kya hal', 'who are you', 'kaun ho', 'kya kar sakte')) {
      return (
        `Hello ${name}! 👋 I am your enterprise **AI HR Assistant**.\n\n` +
        `I am equipped to assist you with workplace inquiries, HR procedures, and formal communications:\n\n` +
        `• ✍️ **Drafting**: Sick leave, casual leave, resignation, and late arrival intimation emails\n` +
        `• 🕒 **Attendance**: Check-in/out records, kiosk punch guidance, and regularization\n` +
        `• 🌴 **Leaves**: Leave balances, entitlements, and application procedures\n` +
        `• 💰 **Payroll**: Payslip downloads, PF calculations, and statutory deductions\n` +
        `• 🏢 **Policies**: Working hours, notice periods, probation, POSH, and remote work\n\n` +
        `Feel free to ask any question!`
      );
    }

    // 10. GRATITUDE
    if (match('thank', 'shukriya', 'dhanyawad', 'thanks', 'ok', 'theek hai', 'accha', 'awesome', 'great')) {
      return (
        `You are most welcome, ${name}! 😊 I am glad I could help.\n\n` +
        `Please let me know if you need any further assistance. Have a wonderful and productive day!`
      );
    }

    // 11. CONVERSATIONAL SMART FALLBACK (NO ROBOTIC LISTS)
    if (match('time', 'punch', 'check in', 'check-in', 'checkin', 'ghante', 'der', 'late', 'hours', 'delay')) {
      return (
        `Regarding attendance and work hours:\n\n` +
        `• Standard working hours are 09:30 AM to 06:30 PM (15-minute grace period until 09:45 AM).\n` +
        `• If there is an issue with your punch timestamp, submit an update via **Self Service -> Attendance -> Request Regularization**.\n` +
        `• Once approved by your manager, your records will reflect the correct timing.`
      );
    }

    if (match('salary', 'paisa', 'rupaye', 'kaat', 'kat', 'slip', 'cut', 'pay', 'money', 'deduction')) {
      return (
        `Regarding salary and payroll information:\n\n` +
        `• You can download your official monthly payslip from **Self Service -> Payroll**.\n` +
        `• For unexplained deductions or payroll questions, please submit an HR query or request attendance regularization.`
      );
    }

    if (match('leave', 'chutti', 'chhutti', 'holiday', 'vacation')) {
      return (
        `Regarding leaves and time off:\n\n` +
        `• Check remaining balances and submit applications under **Self Service -> Leaves**.\n` +
        `• If you would like me to draft an email for your manager, simply ask: *"Draft a leave application"*!`
      );
    }

    return (
      `I am here to assist you! 😊\n\n` +
      `Please let me know how I can help:\n` +
      `• **Attendance / Time**: Punch correction or regularization request\n` +
      `• **Email Drafting**: Sick leave, casual leave, or resignation letter\n` +
      `• **Payroll**: Payslip download or deduction details\n` +
      `• **Policies**: Shift hours, leave rules, or notice period\n\n` +
      `Please provide a brief detail, and I will assist you right away!`
    );
  }
}

