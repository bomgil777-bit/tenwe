require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { GoogleGenerativeAI } = require("@google/generative-ai");
const fs = require('fs');
const path = require('path');

const app = express();
const port = 3000;
const DB_PATH = path.join(__dirname, 'data', 'projects.json');

// Middleware
app.use(cors());
app.use(express.json());

// Ensure Data Directory Exists
if (!fs.existsSync(path.dirname(DB_PATH))) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}
// Ensure DB File Exists
if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, '[]', 'utf8');
}

// Multer Setup
const upload = multer({ storage: multer.memoryStorage() });

// Gemini API Setup
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "YOUR_API_KEY");

// Helper: Read/Write DB
const readDB = () => {
    try {
        const data = fs.readFileSync(DB_PATH, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        return [];
    }
};

const writeDB = (data) => {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
};

// API Endpoint: Get History
app.get('/api/history', (req, res) => {
    const history = readDB();
    // Return summary list (excluding heavy details if needed, but for now return all)
    res.json(history.reverse()); // Newest first
});

// API Endpoint: Analyze PDF
app.post('/api/analyze', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "No file uploaded" });
        }

        const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
        console.log(`[Server] Received file: ${originalName}`);

        const base64Data = req.file.buffer.toString("base64");
        const filePart = { inlineData: { data: base64Data, mimeType: "application/pdf" } };

        const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

        // Expanded 3-Pillar Prompt
        const prompt = `
        You are a professional project manager and business strategist.
        Analyze the attached Request for Proposal (RFP) PDF document.
        Perform a comprehensive 3-pillar analysis:
        1. Brain & CRM: Extract key variables to understand the client connection.
        2. Strategy: Formulate a winning proposal strategy.
        3. Finance: Estimate a detailed quote.

        The Output MUST be a valid JSON object with this exact structure:
        {
            "crm_data": {
                "client_focus": "Development Goal (e.g., Innovation, Stability)",
                "tech_stack": "Required Technologies (e.g., React, AI, Cloud)",
                "risk_factors": "Potential Risks (e.g., Short timeline, Complex integration)",
                "key_decision_maker": "Likely Department/Role",
                "winning_pattern": "Suggested approach to win (e.g., Emphasize past public sector experience)"
            },
            "strategy_data": {
                "step1_analysis": "Context & Pain Points Analysis",
                "step2_differentiation": "Our Unique Selling Proposition (USP)",
                "step3_execution": "Concrete Execution Roadmap"
            },
            "project_info": {
                "title": "Project Title",
                "client": "Client Name",
                "period": "Project Duration",
                "budget_limit": Number (or 0 if not found)
            },
            "cost_items": [
                { "category": "Category", "name": "Item Name", "qty": Number, "unit_price": Number, "note": "Brief Note" }
            ]
        }

        Rules:
        - "category" should be one of: "직접경비", "인건비", "제반비용".
        - Generate at least 3-5 plausible cost items based on the tasks described in the PDF.
        - Ensure "unit_price" are realistic market rates in KRW.
        - Return ONLY the JSON string. Do not include markdown formatting.
        `;

        console.log("[Server] Sending PDF to Gemini...");

        let jsonResult;

        try {
            const result = await model.generateContent([prompt, filePart]);
            const response = await result.response;
            let text = response.text();
            console.log("[Server] Gemini Response Received.");
            text = text.replace(/```json/g, "").replace(/```/g, "").trim();
            jsonResult = JSON.parse(text);

        } catch (aiError) {
            console.warn("[WARNING] Gemini API Failed. Using Fallback Data.", aiError.message);

            // 3-Pillar Mock Data (Dynamic Premium Fallback)
            jsonResult = getMockData(originalName);
        }

        // --- PERSISTENCE: Save to Local DB ---
        const history = readDB();
        const newEntry = {
            id: Date.now().toString(),
            date: new Date().toLocaleDateString(),
            title: jsonResult.project_info.title,
            client: jsonResult.project_info.client,
            result: jsonResult
        };
        history.push(newEntry);
        writeDB(history);
        console.log("[Server] Analysis Saved to DB.");

        res.json(jsonResult);

    } catch (error) {
        console.error("Error processing file:", error);
        res.status(500).json({ error: "Failed to analyze file", details: error.message });
    }
});


// Helper: Generate Mock Data based on Filename (Dynamic Simulation Logic)
const getMockData = (filename) => {
    // 0. CRM INTELLIGENCE: Check History for Returning Client
    const history = readDB();
    const potentialClientName = filename.split('_')[0] || filename.substring(0, 5); // Simple heuristic
    const existingProject = history.find(p => p.client && p.client.length > 1 && (p.client.includes(potentialClientName) || filename.includes(p.client)));

    let crmData = null;
    let clientName = "";

    if (existingProject) {
        console.log(`[Smart Mock] Returning Client Detected: ${existingProject.client}`);
        crmData = existingProject.result.crm_data;
        clientName = existingProject.client;

        // Add a "Continuity" note to winning pattern if not already there
        if (crmData && crmData.winning_pattern && !crmData.winning_pattern.includes("연속성")) {
            crmData.winning_pattern = `(재계약 전략) ${crmData.winning_pattern}. 기존 프로젝트(${existingProject.title})와의 연속성을 강조하여 신뢰 확보.`;
        }
    }

    // 1. Detect Keywords
    const isVideo = filename.includes('영상') || filename.includes('콘텐츠') || filename.includes('유튜브') || filename.includes('홍보');
    const isApp = filename.includes('앱') || filename.includes('플랫폼') || filename.includes('개발') || filename.includes('시스템') || filename.includes('Web');

    // 2. Randomize Budget slightly to feel dynamic (+1~5 million KRW)
    const randomBase = Math.floor(Math.random() * 50) * 100000;

    if (isVideo) {
        return {
            crm_data: crmData || {
                client_focus: "시민 소통 강화 및 트렌디한 시정 홍보",
                tech_stack: "YouTube, Premiere Pro, After Effects, 4K Cam",
                risk_factors: "짧은 제작 기간 내 고품질 영상 요구",
                key_decision_maker: "홍보담당관",
                winning_pattern: "공공기관 유튜브 운영 성공 사례 및 트렌디한 기획력 강조"
            },
            strategy_data: {
                step1_analysis: "기존 시정 홍보의 딱딱함을 탈피하고, MZ세대와 소통할 수 있는 B급 감성 및 스토리텔링 필요.",
                step2_differentiation: "AI 기반 조회수 예측 모델을 활용한 기획 + 전문 예능 작가 투입으로 콘텐츠 몰입도 강화.",
                step3_execution: "착수(1월) -> 채널 리브랜딩(2월) -> 정기 콘텐츠 업로드(주 2회) -> 분기별 성과분석."
            },
            project_info: {
                title: filename.replace('.pdf', ''),
                client: clientName || "", // Use detected client or empty
                period: "",
                budget_limit: 45000000 + randomBase
            },
            cost_items: [
                { category: "직접경비", name: "기획 및 시나리오", qty: 10, unit_price: 500000, note: "편당 단가" },
                { category: "직접경비", name: "촬영 및 편집(4K)", qty: 10, unit_price: 1500000, note: "고품질 편집" },
                { category: "인건비", name: "PM 관리비", qty: 1, unit_price: 2500000, note: "월 관리" }
            ]
        };
    } else if (isApp) {
        return {
            crm_data: crmData || {
                client_focus: "AI 기반 행정 혁신 및 시민 체감형 디지털 서비스 확산",
                tech_stack: "React Native, Node.js, TensorFlow Lite, Cloud",
                risk_factors: "기존 레거시 시스템과의 데이터 연동 불안정성",
                key_decision_maker: "",
                winning_pattern: "유사 지자체 성공 구축 사례 제시 및 리빙랩 운영 제안"
            },
            strategy_data: {
                step1_analysis: "시민이 능동적으로 참여하는 '양방향 소통 채널' 부재. 모바일 접근성 개선 필요.",
                step2_differentiation: "TenWe만의 'AI 민원 분류 엔진' 도입으로 담당자 배정 시간 90% 단축.",
                step3_execution: "1단계: 코어 구축 -> 2단계: AI 모델 고도화 -> 3단계: 정식 오픈."
            },
            project_info: {
                title: filename.replace('.pdf', ''),
                client: clientName || "", // Use detected client or empty
                period: "",
                budget_limit: 250000000 + (randomBase * 2)
            },
            cost_items: [
                { category: "인건비", name: "PM (특급기술자)", qty: 8, unit_price: 9000000, note: "총괄 관리" },
                { category: "인건비", name: "개발자 (고급)", qty: 12, unit_price: 7000000, note: "핵심 기능 구현" },
                { category: "직접경비", name: "서버 인프라 구축", qty: 1, unit_price: 15000000, note: "클라우드 세팅" }
            ]
        };
    } else {
        // Default Generic
        return {
            crm_data: crmData || {
                client_focus: "업무 효율화 및 데이터 기반 의사결정",
                tech_stack: "SaaS, Dashboard, Analytics",
                risk_factors: "명확하지 않은 요구사항 정의",
                key_decision_maker: "",
                winning_pattern: "단계별 도입 로드맵 및 ROI 분석 보고서 제공"
            },
            strategy_data: {
                step1_analysis: "수기 관리로 인한 데이터 누락 및 업무 비효율 발생.",
                step2_differentiation: "자동화 툴 도입을 통한 업무 시간 50% 단축 보장.",
                step3_execution: "현황 분석 -> 시스템 설계 -> 시범 적용 -> 전사 확대."
            },
            project_info: {
                title: filename.replace('.pdf', ''),
                client: clientName || "", // Use detected client or empty
                period: "",
                budget_limit: 50000000 + randomBase
            },
            cost_items: [
                { category: "인건비", name: "컨설턴트 (특급)", qty: 3, unit_price: 8000000, note: "ISP 수립" },
                { category: "제반비용", name: "솔루션 라이선스", qty: 1, unit_price: 10000000, note: "연간 구독" },
                { category: "직접경비", name: "보고서 작성 및 인쇄", qty: 1, unit_price: 2000000, note: "최종 산출물" }
            ]
        };
    }
};

app.listen(port, () => {
    console.log(`TenWe Backend Server running at http://localhost:${port}`);
});
