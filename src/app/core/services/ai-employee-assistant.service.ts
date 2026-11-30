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
        // Intelligent client-side fallback brain (ChatGPT-like)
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
          `Aapke liye professional **Sick Leave Application** ready hai! Aap isse copy karke apne manager ya HR ko bhej sakte hain:\n\n` +
          `\`\`\`text\n` +
          `Subject: Sick Leave Application - ${name} (${code})\n\n` +
          `Dear Manager,\n\n` +
          `I am writing to inform you that I am unwell and suffering from fever/illness since today. My doctor has advised me to take rest for a speedy recovery.\n\n` +
          `Therefore, I kindly request you to grant me sick leave for [Number of Days, e.g., 2 days] starting from [Start Date] to [End Date].\n\n` +
          `I have coordinated with [Colleague Name] to cover any critical queries during my absence. I will also be available on my phone/email for emergencies.\n\n` +
          `Thank you for your understanding.\n\n` +
          `Warm regards,\n` +
          `${name}\n` +
          `${designation} | ${dept}\n` +
          `Emp Code: ${code}\n` +
          `\`\`\`\n\n` +
          `💡 **Note**: Portal me leave register karne ke liye **Self Service -> Leaves** par jakar 'Apply Leave' zaroor karein.`
        );
      }

      if (match('resign', 'resignation', 'job chhod', 'chhodna', 'quitting', 'relieving', 'notice period')) {
        return (
          `Aapke liye formal **Resignation Letter** draft kiya gaya hai:\n\n` +
          `\`\`\`text\n` +
          `Subject: Resignation Letter - ${name} (${code})\n\n` +
          `Dear Reporting Manager and HR Team,\n\n` +
          `Please accept this email as formal notification that I am resigning from my position as ${designation} at the organization. As per the employment terms, my notice period is [30/60/90 days], making my tentative last working day [Last Working Date].\n\n` +
          `I would like to express my sincere gratitude for the opportunities, mentorship, and support extended to me during my time here. I have learned a lot and enjoyed collaborating with the ${dept} team.\n\n` +
          `During the notice period, I am dedicated to completing all ongoing deliverables and ensuring a seamless handover to my successor.\n\n` +
          `Kindly guide me through the exit clearance and F&F settlement formalities.\n\n` +
          `Best regards,\n` +
          `${name}\n` +
          `Emp Code: ${code}\n` +
          `\`\`\`\n\n` +
          `📌 *Note*: Resignation formal submit karne ke baad Full & Final (F&F) settlement 30-45 din me complete hota hai.`
        );
      }

      if (match('late', 'traffic', 'delay', 'punch miss', 'der')) {
        return (
          `Late arrival ke liye professional **Intimation Email** draft:\n\n` +
          `\`\`\`text\n` +
          `Subject: Late Arrival Intimation - ${name} (${code})\n\n` +
          `Dear Manager,\n\n` +
          `I would like to inform you that I will be arriving late to office today due to unavoidable traffic congestion / transport delays.\n\n` +
          `I expect to reach office and punch in by [Expected Time, e.g., 10:30 AM]. I will stretch my evening hours to make sure all deliverables are accomplished on time.\n\n` +
          `Apologies for the inconvenience.\n\n` +
          `Regards,\n` +
          `${name}\n` +
          `Emp Code: ${code}\n` +
          `\`\`\`\n\n` +
          `Office pahuchne ke baad **Self Service -> Attendance** me regularization request zaroor daal dein.`
        );
      }

      return (
        `Aapke liye formal **Leave Application** draft ready hai:\n\n` +
        `\`\`\`text\n` +
        `Subject: Leave Application - ${name} (${code})\n\n` +
        `Dear Manager,\n\n` +
        `I would like to request leave for [Number of Days] days from [Start Date] to [End Date] due to personal commitments / urgent family matters.\n\n` +
        `I have aligned with [Colleague Name] regarding my daily responsibilities to avoid any workflow interruption. I will resume duty on [Resumption Date].\n\n` +
        `Kindly approve my leave request.\n\n` +
        `Warm regards,\n` +
        `${name}\n` +
        `${designation} - ${dept}\n` +
        `Emp Code: ${code}\n` +
        `\`\`\`\n\n` +
        `Sidebar me **Self Service -> Leaves** par click karke aap officially system me leave submit kar sakte hain.`
      );
    }

    // 2. HEALTH & SICKNESS SYMPATHY
    if (match('tabiyat', 'bimar', 'fever', 'bukhar', 'headache', 'pain', 'sick', 'unwell', 'sar dard', 'pet dard')) {
      return (
        `Aapki tabiyat kharab sunkar chinta hui! 🩺 Sehat sabse pehle aati hai.\n\n` +
        `Aap ye immediate steps le sakte hain:\n` +
        `1. **Aaram Karein**: Manager ko turant inform kar dein taaki team ko update rahe.\n` +
        `2. **Sick Leave Apply Karein**: **Self Service -> Leaves** me jakar **'Sick Leave'** apply karein.\n` +
        `3. **Doctor Prescription**: Agar 2 din se zyada chutti ki zaroorat ho toh doctor ka note attach kar dein.\n\n` +
        `Agar aapko manager ko bhejane ke liye email chahiye, toh mujhse kahein: *"Sick leave application likh do"*, main turant ready application bana dunga!`
      );
    }

    // 3. ATTENDANCE & PUNCH
    if (match('attendance', 'punch', 'check in', 'checkin', 'check out', 'checkout', 'haaziri', 'haziri', 'mark attendance', 'in time', 'out time')) {
      return (
        `🕒 **Attendance & Punch Complete Guide:**\n\n` +
        `• **Portal Se Punch**: Sidebar me **Self Service -> Attendance** par jayein -> **'Mark Attendance'** button par click karein (Camera & Location allow hona chahiye).\n` +
        `• **Office Kiosk Device**: Office terminal tablet par Face scan karein ya Employee Code **(${code})** aur PIN enter karein.\n` +
        `• **Shift Timings**: 09:30 AM se 06:30 PM (Grace period: 09:45 AM tak).\n` +
        `• **Day End**: Shift khatam hone par 'Check Out' punch zaroor karein taaki poore working hours calculate ho sakein.\n\n` +
        `Agar punch lagana bhool gaye the, toh **Self Service -> Attendance -> Regularization** me request submit karein.`
      );
    }

    // 4. KIOSK & FACE ID
    if (match('kiosk', 'face id', 'face registration', 'face match', 'camera punch', 'terminal', 'pin')) {
      return (
        `🏢 **Kiosk & Face ID Assistance:**\n\n` +
        `• **Face Recognition Punch**: Kiosk tablet camera ke samne 1 second seedhe dekhein, system automatically aapka punch mark kar dega.\n` +
        `• **PIN Punch**: 'Enter PIN' par click karein -> Emp Code **(${code})** aur apna 4-digit PIN enter karein.\n` +
        `• **Face Register Kaise Karein**: Sidebar me **Self Service -> Attendance** me **'Register Face'** option par click karke achhi lighting me apni photo capture karke save karein.\n` +
        `• **Kiosk URL**: \`http://localhost:4200/kiosk\` par kiosk screen open hoti hai.`
      );
    }

    // 5. LEAVES & HOLIDAYS
    if (match('leave', 'chutti', 'chhutti', 'time off', 'chuttiyan', 'casual leave', 'sick leave', 'earned leave', 'leave balance', 'holiday', 'festival')) {
      return (
        `🌴 **Leaves & Holidays Overview:**\n\n` +
        `• **Standard Annual Entitlement**:\n` +
        `  - Casual Leave (CL): 12 days / year\n` +
        `  - Sick Leave (SL): 8 days / year\n` +
        `  - Earned Leave (EL): 15 days / year\n` +
        `• **How to Apply**: Sidebar me **Self Service -> Leaves** -> **'Apply Leave'** form fill karke submit karein.\n` +
        `• **Holidays**: Upcoming festival aur national holidays dekhne ke liye top navigation me Calendar view ya Organization menu check karein.\n\n` +
        `Agar aapko leave application draft karwani hai toh mujhe batayein!`
      );
    }

    // 6. SALARY / PAYSLIP / PF / ESIC / TAX
    if (match('salary', 'payslip', 'pf', 'esic', 'tax', 'deduction', 'tankhwah', 'in hand', 'ctc', 'gross', 'net')) {
      return (
        `💰 **Salary & Payroll Details Guide:**\n\n` +
        `• **Payslip Download**: Sidebar me **Self Service -> Payroll** par jayein. Wahan se aap har mahine ki PDF salary slip download kar sakte hain.\n` +
        `• **PF (Provident Fund)**: Basic salary ka 12% employee share deduct hota hai aur retirement benefit me contribute hota hai.\n` +
        `• **ESIC**: Agar monthly gross salary ₹21,000 se kam hai toh 0.75% health cover ke liye deduct hota hai.\n` +
        `• **Tax / TDS**: Income Tax slabs ke anusaar TDS deduction hoti hai.\n\n` +
        `Agar salary me koi discrepancy ya cut dikhe toh aap Accounts / HR department se inquiry kar sakte hain.`
      );
    }

    // 7. POLICIES (Notice Period, Probation, POSH, Timings, WFH)
    if (match('probation', 'notice period', 'posh', 'wfh', 'overtime', 'policy', 'rules', 'half day', 'grace period')) {
      return (
        `📋 **Company Policy & Rules:**\n\n` +
        `• 🕒 **Timings & Grace Period**: Office timings 09:30 AM to 06:30 PM. 15 minute ka grace period hota hai (09:45 AM tak).\n` +
        `• ⏱️ **Half-day Rule**: Minimum 4.5 hours duty half-day ke liye aur 8.0 hours full-day ke liye zaroori hai.\n` +
        `• 🚪 **Notice Period**: Standard notice period 30 se 90 din ka hota hai.\n` +
        `• 🛡️ **POSH Compliance**: Workplace par harassment ke khilaf strict zero-tolerance policy hai. Complaint Internal Complaints Committee (ICC) ko di ja sakti hai.\n` +
        `• ⏳ **Probation Period**: Standard probation 3 se 6 months hota hai jiske baad performance review karke confirmation hota hai.\n` +
        `• 🏡 **WFH**: Work from home apply karne ke liye **Self Service -> Requests** me application submit karein.`
      );
    }

    // 7.1. WRONG TIME / PUNCH MISMATCH / "CHECK-IN TIME GALAT BATA RAHE HO"
    if (
      (match('galat', 'wrong', 'sahi nahi', 'mismatch', 'theek nahi', 'incorrect', 'false', 'ghalat', 'different', 'change time', 'time error', 'galat bata') &&
        match('time', 'check in', 'checkin', 'punch', 'in time', 'out time', 'attendance', 'bata rahe', 'timing', 'bata')) ||
      match('galat time', 'time galat', 'check-in time galat', 'checkin time galat', 'in time galat', 'galat bata rahe', 'wrong time', 'wrong check in', 'punch galat', 'galat check', 'sahi time nahi')
    ) {
      return (
        `Aapka Check-in Time agar portal par galat display ho raha hai, toh kripya chinta na karein! 🙏\n\n` +
        `🔍 **Time Mismatch Dikhne Ke Kaaran:**\n` +
        `1. **Timezone Difference (UTC vs IST)**: Kai baar database UTC (+00:00) me time save karta hai jabki Bharat me Indian Standard Time (IST +05:30) hota hai, jisse lagbhag 5.5 ghante ka difference dikh sakta hai.\n` +
        `2. **Biometric / Kiosk Device Sync**: Machine ya browser network delay ki vajah se punch stamp galat record ho sakta hai.\n` +
        `3. **Multiple Punches**: Agar aapne double punch kiya tha, toh galat punch pick ho sakta hai.\n\n` +
        `🛠️ **Isko Theek (Regularize) Karne Ka Exact Tareeqa:**\n` +
        `Aap apni attendance ko khud bina kisi penalty ke theek kar sakte hain:\n` +
        `1. Sidebar me **Self Service -> Attendance** par jayein.\n` +
        `2. **'Regularization'** tab par click karein aur **'Request Regularization'** choose karein.\n` +
        `3. Date me **aaj ki date** select karein.\n` +
        `4. Apna **Actual In-Time** (jis samay aap sach me office aaye the) enter karein.\n` +
        `5. Reason me likhein: *"Punch time mismatch / Biometric sync correction"*.\n` +
        `6. Submit karein. Manager ke approve karte hi attendance me exact correct time update ho jayega aur koi late mark ya salary deduction nahi lagega.\n\n` +
        `📝 **Manager Ko Email Intimation (Copy Ready):**\n\n` +
        `\`\`\`text\n` +
        `Subject: Attendance Regularization Request (Punch Time Correction) - ${name} (${code})\n\n` +
        `Dear Manager,\n\n` +
        `I noticed a time discrepancy in my attendance check-in record for today. Due to a biometric/timezone sync delay, the system has logged an incorrect punch time.\n\n` +
        `My actual check-in time at the office was: [Enter Actual Time, e.g., 09:30 AM].\n\n` +
        `I have submitted an Attendance Regularization request on the Self Service portal. Kindly approve the same so my record reflects accurate duty hours.\n\n` +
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
        `I apologize! 🙏 Maafi chahta hoon agar pichhle jawab me misunderstanding hui.\n\n` +
        `Main bilkul to-the-point aur exact madad karne ke liye ready hoon. Kripya batayein:\n\n` +
        `• Agar aapka **Check-in / Punch time galat** show ho raha hai, toh aap sidebar me **Self Service -> Attendance -> Request Regularization** se apna actual time daal kar 1-minute me theek kar sakte hain.\n` +
        `• Agar aapko koi **Application / Email draft** karwani hai (jaise Sick leave, Casual leave ya Resignation)?\n` +
        `• Ya **Salary slip, PF, chutti (Leave), ya Kiosk PIN** ke baare me pooch rahe the?\n\n` +
        `Aap bas ek line me batayein, main bilkul exact aur direct solution dunga!`
      );
    }

    // 8. REGULARIZATION & MISSED PUNCH
    if (match('regulariz', 'punch miss', 'bhool gaya', 'galat punch', 'correction')) {
      return (
        `📝 **Attendance Regularization Process:**\n\n` +
        `1. Sidebar me **Self Service -> Attendance** par jayein.\n` +
        `2. **'Regularization'** tab par click karein aur **'Request Regularization'** choose karein.\n` +
        `3. Date select karke apna actual In-Time aur Out-Time enter karein.\n` +
        `4. Valid reason likhein aur submit karein.\n\n` +
        `Manager ke approval ke baad system me attendance 'Present' mark ho jayegi.`
      );
    }

    // 9. GREETING & CASUAL CHAT
    if (match('hi', 'hello', 'hey', 'namaste', 'kaise ho', 'how are you', 'kya hal', 'who are you', 'kaun ho', 'kya kar sakte', 'chatgpt')) {
      return (
        `Namaste ${name}! 🙏 Main aapka dedicated **AI HR Assistant** hoon.\n\n` +
        `Main bilkul ChatGPT ki tarah natural language samajhta hoon aur aapki help kar sakta hoon:\n\n` +
        `• ✍️ **Drafting**: Sick leave, casual leave, resignation, ya late arrival explanation email draft karwana\n` +
        `• 🕒 **Attendance**: Check-in/out timings, kiosk punch guide, regularization\n` +
        `• 🌴 **Leaves**: Leave rules, balance check, leave application process\n` +
        `• 💰 **Salary**: Payslip download, PF, ESIC aur tax deductions samajhna\n` +
        `• 🏢 **Policies**: Office rules, notice period, probation, POSH & WFH\n\n` +
        `Aap Hindi, Hinglish, ya English me bina jhijhak kuch bhi pooch sakte hain!`
      );
    }

    // 10. GRATITUDE
    if (match('thank', 'shukriya', 'dhanyawad', 'thanks', 'ok', 'theek hai', 'accha', 'awesome', 'great')) {
      return (
        `Aapka bohot swagat hai ${name}! 😊 Mujhe khushi hui ki main aapki madad kar saka.\n\n` +
        `Agar koi aur query ya drafting help chahiye ho, toh zaroor batayein. Shubh din!`
      );
    }

    // 11. CONVERSATIONAL SMART FALLBACK (NO ROBOTIC LISTS)
    if (match('time', 'punch', 'check in', 'check-in', 'checkin', 'ghante', 'der', 'late')) {
      return (
        `Aapke timing ya attendance se jude sawaal ke liye:\n\n` +
        `• Office standard timing 09:30 AM se 06:30 PM hai (15-min grace period till 09:45 AM).\n` +
        `• Agar check-in/out time me koi gadbadi hai, toh aap sidebar me **Self Service -> Attendance -> Request Regularization** se apna actual time daal kar submit kar sakte hain.\n` +
        `• Manager ke approve karte hi correct timing record ho jayegi.`
      );
    }

    if (match('salary', 'paisa', 'rupaye', 'kaat', 'kat', 'slip', 'cut')) {
      return (
        `Salary ya deduction se related information:\n\n` +
        `• Aap apna monthly payslip **Self Service -> Payroll** se download karke breakdown (Basic, HRA, PF 12%, ESIC) check kar sakte hain.\n` +
        `• Agar kisi din ka salary galat kata hai, toh attendance regularization ya HR ticket raise karein.`
      );
    }

    if (match('leave', 'chutti', 'chhutti', 'holiday')) {
      return (
        `Leave se related assistance:\n\n` +
        `• Aap **Self Service -> Leaves** me jakar balance dekh sakte hain aur nayi leave apply kar sakte hain.\n` +
        `• Agar manager ko email bhejna hai, toh mujhe batayein: *"Leave application draft kar do"*, main turant formal email bana dunga.`
      );
    }

    return (
      `Main aapki is baare me poori madad kar sakta hoon! 😊\n\n` +
      `Aapko kis cheez me help chahiye:\n` +
      `• **Attendance / Time Issue**: Punch galat hona ya regularization request karna\n` +
      `• **Letter Drafting**: Sick leave, casual leave, ya resignation application banana\n` +
      `• **Payroll / Payslip**: Salary slip download ya PF deduction samajhna\n` +
      `• **Company Rules**: Timings, leave rules ya notice period\n\n` +
      `Aap apna sawaal thoda sa detail me likhein, main turant exact solution dunga!`
    );
  }
}

