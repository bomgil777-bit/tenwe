import React, { useState, useEffect } from 'react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import './dashboard.css';

// --- CONSTANTS ---
const FIRM_INFO = {
    name: "(주)써머트리",
    ceo: "김선영",
    reg_no: "529-86-00470",
    address: "부산광역시 동래구 사직북로28번길 172, 2층",
    contact: "051-638-0777",
    email: "contact@tenwe.co.kr",
    manager: "박지민 팀장"
};

const INITIAL_PROJECT_INFO = {
    title: "Project Title",
    client: "Client Name",
    period: "YYYY.MM ~ YYYY.MM",
    budget_limit: 0
};

const Dashboard = () => {
    // --- State Management ---
    const [activeTab, setActiveTab] = useState('finance'); // 'brain', 'strategy', 'finance'

    // Data States
    const [projectInfo, setProjectInfo] = useState(INITIAL_PROJECT_INFO);
    const [crmData, setCrmData] = useState(null); // Module 1
    const [strategyData, setStrategyData] = useState(null); // Module 2
    const [costItems, setCostItems] = useState([]); // Module 3

    // UI States
    const [demoState, setDemoState] = useState('landing'); // 'landing' | 'analyzing' | 'complete'
    const [analysisProgress, setAnalysisProgress] = useState(0);
    const [historyList, setHistoryList] = useState([]);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    // Finance Module States
    const [truncationMode, setTruncationMode] = useState('original');
    const [isEditMode, setIsEditMode] = useState(false);
    const [chatMessages, setChatMessages] = useState([]);
    const [targetBudget, setTargetBudget] = useState('');
    const [isKakaoOpen, setIsKakaoOpen] = useState(true); // Chatbot always available

    // --- Calculation Logic (Finance Module) ---
    const calculateQuote = () => {
        const directCostSum = costItems.reduce((acc, item) => acc + item.supply_price, 0);
        const agencyFee = Math.floor(directCostSum * 0.16);
        const supplyTotal = directCostSum + agencyFee;
        const vat = Math.floor(supplyTotal * 0.1);
        let grandTotal = supplyTotal + vat;

        if (truncationMode === 'ten_thousand') grandTotal = Math.floor(grandTotal / 10000) * 10000;
        else if (truncationMode === 'thousand') grandTotal = Math.floor(grandTotal / 1000) * 1000;
        else if (truncationMode === 'hundred_thousand') grandTotal = Math.floor(grandTotal / 100000) * 100000;

        return { directCostSum, agencyFee, supplyTotal, vat, grandTotal };
    };

    const totals = calculateQuote();

    const formatCurrency = (val) => new Intl.NumberFormat('ko-KR').format(val);

    // --- Effects ---
    // Fetch History on Mount
    useEffect(() => {
        fetchHistory();
    }, [demoState]); // Refresh when state changes to complete

    const fetchHistory = async () => {
        try {
            const res = await fetch('http://localhost:3000/api/history');
            if (res.ok) {
                const data = await res.json();
                setHistoryList(data);
            }
        } catch (e) {
            console.error("Failed to fetch history");
        }
    };

    // Analyzing Simulation
    useEffect(() => {
        if (demoState === 'analyzing') {
            const interval = setInterval(() => {
                setAnalysisProgress(prev => (prev >= 90 ? prev : prev + 1));
            }, 100);
            return () => clearInterval(interval);
        }
    }, [demoState]);

    // Initial Chat Message
    useEffect(() => {
        if (demoState === 'complete' && chatMessages.length === 0) {
            setTimeout(() => {
                const msg = {
                    id: 1,
                    sender: 'bot',
                    text: `대표님, '${projectInfo.title}' 분석이 완료되었습니다. 3단계 전략과 초안 견적서를 확인해주세요.`,
                    options: ['전체 브리핑 해줘', '견적서 바로 수정할게', 'PDF로 저장해줘']
                };
                setChatMessages([msg]);
            }, 1500);
        }
    }, [demoState]);

    // --- Handlers ---
    const handleDrop = async (e) => {
        e.preventDefault();
        const files = e.dataTransfer ? e.dataTransfer.files : e.target.files;
        if (!files || files.length === 0) return;

        const file = files[0];
        setDemoState('analyzing');
        setAnalysisProgress(0);

        try {
            const formData = new FormData();
            formData.append('file', file);

            const response = await fetch('http://localhost:3000/api/analyze', {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) throw new Error('API Error');

            const result = await response.json();
            loadProjectData(result);
            fetchHistory(); // Update Sidebar

            setAnalysisProgress(100);
            setTimeout(() => {
                setDemoState('complete');
                setActiveTab('brain');
            }, 500);

        } catch (error) {
            console.error("Analysis Failed", error);
            setTimeout(() => setDemoState('complete'), 2000);
        }
    };

    const loadProjectData = (data) => {
        // Handle direct data or nested 'result' from history
        const source = data.result ? data.result : data;

        setProjectInfo(prev => ({ ...prev, ...source.project_info }));
        setCrmData(source.crm_data);
        setStrategyData(source.strategy_data);

        if (source.cost_items) {
            const processedItems = source.cost_items.map((item, index) => ({
                ...item,
                id: index + 1,
                supply_price: item.qty * item.unit_price
            }));
            setCostItems(processedItems);
        }
    };

    const handleHistoryClick = (item) => {
        loadProjectData(item);
        setDemoState('complete');
        // Optional: Close sidebar on mobile
    };

    const handleDragOver = (e) => e.preventDefault();

    // Auto-Fit Logic
    const handleAutoFit = () => {
        const target = parseInt(targetBudget.replace(/,/g, ''), 10);
        if (!target || target <= 0) {
            alert("유효한 목표 금액을 입력해주세요.");
            return;
        }

        let autoTruncationMode = 'original';
        if (target % 10000 === 0) autoTruncationMode = 'ten_thousand';
        else if (target % 1000 === 0) autoTruncationMode = 'thousand';

        const currentDirectSum = costItems.reduce((acc, item) => acc + item.supply_price, 0);
        if (currentDirectSum === 0) return;

        const targetDirectSum = target / 1.276;
        const ratio = targetDirectSum / currentDirectSum;

        let newItems = costItems.map(item => {
            let newPrice = Math.floor(item.unit_price * ratio);
            newPrice = Math.floor(newPrice / 10) * 10;
            return {
                ...item,
                unit_price: newPrice,
                supply_price: item.qty * newPrice
            };
        });

        const checkTotal = (items) => {
            const d = items.reduce((acc, i) => acc + (i.qty * i.unit_price), 0);
            const f = Math.floor(d * 0.16);
            const s = d + f;
            const v = Math.floor(s * 0.1);
            let g = s + v;
            if (autoTruncationMode === 'ten_thousand') g = Math.floor(g / 10000) * 10000;
            else if (autoTruncationMode === 'thousand') g = Math.floor(g / 1000) * 1000;
            return g;
        };

        let iterations = 0;
        while (checkTotal(newItems) < target && iterations < 500) {
            newItems[0].unit_price += 10;
            newItems[0].supply_price = newItems[0].qty * newItems[0].unit_price;
            iterations++;
        }

        setCostItems(newItems);
        setTruncationMode(autoTruncationMode);
        alert(`목표 금액 ${formatCurrency(target)}원에 맞췄습니다!`);
    };

    const handleItemChange = (id, field, value) => {
        setCostItems(prev => prev.map(item => {
            if (item.id === id) {
                const updated = { ...item, [field]: value };
                if (field === 'qty' || field === 'unit_price') {
                    updated.supply_price = updated.qty * updated.unit_price;
                }
                return updated;
            }
            return item;
        }));
    };

    const handleDownloadPDF = async () => {
        const element = document.querySelector('.printable-quote');
        const originalDisplay = element.style.display;
        element.style.display = 'block';

        try {
            const canvas = await html2canvas(element, { scale: 2, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`Estimate_${projectInfo.client}.pdf`);

            setChatMessages(prev => [...prev, { id: Date.now(), sender: 'bot', text: `📄 견적서(${projectInfo.client}) PDF 다운로드가 완료되었습니다.` }]);

        } catch (error) {
            alert("PDF 생성 오류");
        } finally {
            element.style.display = originalDisplay;
        }
    };

    const handleOptionClick = (option) => {
        const userMsg = { id: Date.now(), sender: 'user', text: option };
        setChatMessages(prev => [...prev, userMsg]);

        if (option.includes("브리핑")) {
            setTimeout(() => {
                setChatMessages(prev => [...prev, { id: Date.now() + 1, sender: 'bot', text: `💡 이번 프로젝트는 '${crmData?.client_focus || '혁신'}'에 초점을 맞춰야 합니다. 특히 '${crmData?.key_decision_maker || '담당자'}'를 공략하기 위해 '${crmData?.winning_pattern || '데이터 기반'}' 전략을 추천드립니다.` }]);
            }, 500);
        } else if (option.includes("수정")) {
            setIsEditMode(true);
            setActiveTab('finance');
            setTimeout(() => {
                setChatMessages(prev => [...prev, { id: Date.now() + 1, sender: 'bot', text: "✏️ 편집 모드 활성화! Finance 탭에서 단가와 수량을 수정해주세요." }]);
            }, 500);
        } else if (option.includes("PDF")) {
            handleDownloadPDF();
        } else if (option.includes("전송")) {
            setTimeout(() => {
                setChatMessages(prev => [...prev, { id: Date.now() + 1, sender: 'bot', text: `🚀 ${projectInfo.client} 담당자에게 메일 발송을 완료했습니다!` }]);
            }, 1000);
        }
    };

    // --- Components ---
    const PrintableQuote = () => (
        <div className="printable-quote" style={{ display: 'none', width: '210mm', padding: '20mm', backgroundColor: 'white', color: 'black', fontFamily: 'serif' }}>
            <div style={{ textAlign: 'center', marginBottom: '30px', borderBottom: '2px solid black', paddingBottom: '10px' }}>
                <h1 style={{ fontSize: '24pt', fontWeight: 'bold', margin: '0' }}>견 적 서</h1>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '30px' }}>
                <div style={{ width: '45%' }}>
                    <p><strong>수 신:</strong> {projectInfo.client} 귀하</p>
                    <p><strong>건 명:</strong> {projectInfo.title}</p>
                    <p><strong>금 액:</strong> ￦{formatCurrency(totals.grandTotal)} (VAT 포함)</p>
                    <p><strong>일 자:</strong> {new Date().toLocaleDateString()}</p>
                </div>
                <div style={{ width: '45%', border: '1px solid #000', padding: '15px', fontSize: '0.9rem', position: 'relative' }}>
                    <p style={{ margin: '4px 0' }}><strong>공 급 자:</strong> {FIRM_INFO.name}</p>
                    <p style={{ margin: '4px 0' }}><strong>대 표 자:</strong> {FIRM_INFO.ceo}</p>
                    <p style={{ margin: '4px 0' }}><strong>등록번호:</strong> {FIRM_INFO.reg_no}</p>
                    <p style={{ margin: '4px 0' }}><strong>주　　소:</strong> {FIRM_INFO.address}</p>
                    <p style={{ margin: '4px 0' }}><strong>전화번호:</strong> {FIRM_INFO.contact}</p>
                    <p style={{ margin: '4px 0' }}><strong>이 메 일:</strong> {FIRM_INFO.email}</p>
                    <p style={{ margin: '4px 0' }}><strong>담 당 자:</strong> {FIRM_INFO.manager}</p>

                    <div style={{
                        position: 'absolute', top: '15px', right: '20px', width: '60px', height: '60px',
                        border: '3px solid #c0392b', borderRadius: '50%', color: '#c0392b',
                        display: 'flex', justifyContent: 'center', alignItems: 'center',
                        fontSize: '0.8rem', fontWeight: 'bold', transform: 'rotate(-5deg)', opacity: 0.8
                    }}>
                        <div style={{ textAlign: 'center', lineHeight: '1.1' }}>(주)<br />써머트리<br />인</div>
                    </div>
                </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid black' }}>
                <thead>
                    <tr style={{ backgroundColor: '#f0f0f0', borderBottom: '1px solid black' }}>
                        <th style={{ border: '1px solid black', padding: '8px', width: '40%' }}>품목</th>
                        <th style={{ border: '1px solid black', padding: '8px', width: '10%', textAlign: 'center' }}>수량</th>
                        <th style={{ border: '1px solid black', padding: '8px', width: '25%', textAlign: 'right' }}>단가</th>
                        <th style={{ border: '1px solid black', padding: '8px', width: '25%', textAlign: 'right' }}>공급가액</th>
                    </tr>
                </thead>
                <tbody>
                    {costItems.map((item) => (
                        <tr key={item.id}>
                            <td style={{ border: '1px solid black', padding: '8px' }}>{item.name}</td>
                            <td style={{ border: '1px solid black', padding: '8px', textAlign: 'center' }}>{item.qty}</td>
                            <td style={{ border: '1px solid black', padding: '8px', textAlign: 'right' }}>{formatCurrency(item.unit_price)}</td>
                            <td style={{ border: '1px solid black', padding: '8px', textAlign: 'right' }}>{formatCurrency(item.supply_price)}</td>
                        </tr>
                    ))}
                    <tr style={{ borderTop: '2px double black' }}>
                        <td colSpan="3" style={{ border: '1px solid black', padding: '8px', textAlign: 'right', fontWeight: 'bold' }}>합계</td>
                        <td style={{ border: '1px solid black', padding: '8px', textAlign: 'right', fontWeight: 'bold' }}>{formatCurrency(totals.grandTotal)}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    );

    const KakaoWidget = () => (
        <div className="kakao-chat-widget">
            <div className="kakao-header" onClick={() => setIsKakaoOpen(!isKakaoOpen)} style={{ cursor: 'pointer' }}>
                <span>🟡</span> <strong>TenWe Secretary</strong>
                <span style={{ marginLeft: 'auto' }}>{isKakaoOpen ? '▼' : '▲'}</span>
            </div>
            {isKakaoOpen && (
                <div className="kakao-body">
                    <div className="chat-messages" style={{ flex: 1, overflowY: 'auto', padding: '10px' }}>
                        {chatMessages.map((msg) => (
                            <div key={msg.id} className={`chat-bubble ${msg.sender === 'bot' ? 'bubble-receive' : 'bubble-send'}`}>
                                {msg.sender === 'bot' && <div style={{ fontWeight: 'bold', fontSize: '0.8rem', marginBottom: '2px' }}>Brain</div>}
                                {msg.text}
                                {msg.options && (
                                    <div className="chat-options">
                                        {msg.options.map((opt, idx) => (
                                            <button key={idx} className="option-btn" onClick={() => handleOptionClick(opt)}>
                                                {opt}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                    {/* Prompt Input Area */}
                    <div className="chat-input-area" style={{ borderTop: '1px solid #eee', padding: '10px', display: 'flex' }}>
                        <input
                            type="text"
                            placeholder="명령어 입력 (예: 클라이언트 변경해줘)"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    handleOptionClick(e.target.value);
                                    e.target.value = '';
                                }
                            }}
                            style={{ flex: 1, padding: '8px', borderRadius: '4px', border: '1px solid #ccc', marginRight: '5px' }}
                        />
                        <button style={{ background: '#F1C40F', border: 'none', borderRadius: '4px', padding: '0 10px', fontWeight: 'bold' }}>➤</button>
                    </div>
                </div>
            )}
        </div>
    );

    const HistorySidebar = () => (
        <div className={`history-sidebar ${isSidebarOpen ? 'open' : ''}`}>
            <div className="sidebar-header">
                <h3 style={{ margin: 0, color: '#F1C40F' }}>Recent Projects</h3>
                <button onClick={() => setIsSidebarOpen(false)} style={{ background: 'transparent', border: 'none', color: 'white', fontSize: '1.2rem' }}>×</button>
            </div>
            <div className="sidebar-content">
                {historyList.map(item => (
                    <div key={item.id} className={`history-item ${projectInfo.title === item.title ? 'active' : ''}`} onClick={() => handleHistoryClick(item)}>
                        <div className="history-date">{item.date}</div>
                        <div className="history-title">{item.title}</div>
                        <div style={{ fontSize: '0.8rem', color: '#7f8c8d' }}>{item.client}</div>
                    </div>
                ))}
            </div>
        </div>
    );

    // --- Main Render Logic ---
    return (
        <div className="app-wrapper">
            {/* Sidebar Toggle (Only Visible when closed) */}
            {demoState === 'complete' && !isSidebarOpen && (
                <button className="sidebar-toggle-btn" onClick={() => setIsSidebarOpen(true)}>
                    ▶
                </button>
            )}

            {/* Sidebar */}
            {demoState === 'complete' && <HistorySidebar />}

            <div className="dashboard-container" style={{ maxWidth: isSidebarOpen ? 'calc(100% - 280px)' : '1200px', marginLeft: isSidebarOpen ? '0' : 'auto' }}>
                {/* 1. Landing */}
                {demoState === 'landing' && (
                    <div className="landing-container">
                        <div className="landing-hero">
                            <h1>TENWE Platform</h1>
                            <p>AI-Powered Project Analysis & Strategy Architect</p>
                            <button className="btn btn-send" onClick={() => document.getElementById('landingFileInput').click()}>Start Project</button>
                        </div>
                        <div className="landing-drop-area" onDrop={handleDrop} onDragOver={handleDragOver} onClick={() => document.getElementById('landingFileInput').click()}>
                            <h3 style={{ color: 'white' }}>Drop RFP File Here</h3>
                        </div>
                        <input type="file" id="landingFileInput" style={{ display: 'none' }} onChange={handleDrop} />
                    </div>
                )}

                {/* 2. Analyzing */}
                {demoState === 'analyzing' && (
                    <div className="intro-container">
                        <div className="analysis-screen">
                            <h2>Brain Engine Analyzing...</h2>
                            <div className="progress-bar"><div className="progress-fill" style={{ width: `${analysisProgress}%` }}></div></div>
                        </div>
                    </div>
                )}

                {/* 3. Dashboard */}
                {demoState === 'complete' && (
                    <div>
                        <header className="header-section">
                            <div>
                                <h1 className="brand-title">TenWe Project Architect</h1>
                                <div className="project-meta-edit" style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '10px' }}>
                                    <input
                                        type="text"
                                        value={projectInfo.title}
                                        onChange={(e) => setProjectInfo({ ...projectInfo, title: e.target.value })}
                                        placeholder="프로젝트명 입력"
                                        style={{ fontSize: '1.2rem', fontWeight: 'bold', padding: '5px', borderRadius: '4px', border: '1px solid #444', background: '#2c3e50', color: 'white', width: '300px' }}
                                    />
                                    <span style={{ color: '#7f8c8d' }}>|</span>
                                    <input
                                        type="text"
                                        value={projectInfo.client}
                                        onChange={(e) => setProjectInfo({ ...projectInfo, client: e.target.value })}
                                        placeholder="고개사명 입력 (예: 부천시)"
                                        style={{ fontSize: '1.1rem', padding: '5px', borderRadius: '4px', border: '1px solid #444', background: '#2c3e50', color: 'white', width: '200px' }}
                                    />
                                </div>
                            </div>
                            <div className="firm-info">
                                <p><strong>(주)써머트리</strong></p>
                                <button className="btn btn-send" onClick={() => { setDemoState('landing'); setCrmData(null); }}>New Project</button>
                            </div>
                        </header>

                        <div className="nav-tabs">
                            <div className={`nav-tab ${activeTab === 'brain' ? 'active' : ''}`} onClick={() => setActiveTab('brain')}><h3>Brain & CRM</h3></div>
                            <div className={`nav-tab ${activeTab === 'strategy' ? 'active' : ''}`} onClick={() => setActiveTab('strategy')}><h3>Strategy</h3></div>
                            <div className={`nav-tab ${activeTab === 'finance' ? 'active' : ''}`} onClick={() => setActiveTab('finance')}><h3>Finance</h3></div>
                        </div>

                        <div className="content-area">
                            {/* Tab 1 CRM */}
                            {activeTab === 'brain' && crmData && (
                                <div className="tab-content fade-in">
                                    <div className="crm-grid">
                                        <div className="crm-card"><h4>Focus</h4><p>{crmData.client_focus}</p></div>
                                        <div className="crm-card"><h4>Tech</h4><p>{crmData.tech_stack}</p></div>
                                        <div className="crm-card highlight"><h4>Risk</h4><p>{crmData.risk_factors}</p></div>
                                        <div className="crm-card"><h4>Decision Maker</h4><p>{crmData.key_decision_maker}</p></div>
                                    </div>
                                    <div className="crm-card highlight" style={{ marginTop: '20px' }}><h4>🏆 Winning Pattern</h4><p>{crmData.winning_pattern}</p></div>
                                </div>
                            )}

                            {/* Tab 2 Strategy */}
                            {activeTab === 'strategy' && strategyData && (
                                <div className="strategy-steps tab-content fade-in">
                                    <div className="step-card"><div className="step-number">1</div><div><h4>Context</h4><p>{strategyData.step1_analysis}</p></div></div>
                                    <div className="step-card"><div className="step-number">2</div><div><h4>USP</h4><p>{strategyData.step2_differentiation}</p></div></div>
                                    <div className="step-card"><div className="step-number">3</div><div><h4>Execution</h4><p>{strategyData.step3_execution}</p></div></div>
                                </div>
                            )}

                            {/* Tab 3 Finance */}
                            {activeTab === 'finance' && (
                                <div className="tab-content fade-in">
                                    <section className="quote-table-wrapper">
                                        <table className="quote-table">
                                            <thead><tr><th>Cat</th><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
                                            <tbody>
                                                {costItems.map((item) => (
                                                    <tr key={item.id}>
                                                        <td>{item.category}</td>
                                                        <td>{item.name}</td>
                                                        <td>
                                                            {isEditMode ?
                                                                <input type="number" value={item.qty} onChange={(e) => handleItemChange(item.id, 'qty', parseInt(e.target.value) || 0)} style={{ width: '50px' }} />
                                                                : item.qty}
                                                        </td>
                                                        <td className="text-right">
                                                            {isEditMode ?
                                                                <input type="number" value={item.unit_price} onChange={(e) => handleItemChange(item.id, 'unit_price', parseInt(e.target.value) || 0)} style={{ width: '100px', textAlign: 'right' }} />
                                                                : formatCurrency(item.unit_price)}
                                                        </td>
                                                        <td className="text-right">{formatCurrency(item.supply_price)}</td>
                                                    </tr>
                                                ))}
                                                <tr className="row-highlight"><td colSpan="4" className="text-right"><strong>Subtotal</strong></td><td className="text-right">{formatCurrency(totals.directCostSum)}</td></tr>
                                                <tr className="agency-fee-row"><td colSpan="4" className="text-right"><strong>Agency Fee (16%)</strong></td><td className="text-right">{formatCurrency(totals.agencyFee)}</td></tr>
                                            </tbody>
                                        </table>
                                    </section>

                                    <section className="summary-section">
                                        <div className="summary-grid">
                                            <div className="final-total summary-label">Grand Total</div>
                                            <div className="final-total summary-value" style={{ color: '#c0392b' }}>{formatCurrency(totals.grandTotal)} KRW</div>
                                        </div>
                                    </section>

                                    <div className="interaction-bar">
                                        <div className="control-group">
                                            <label>Target:</label>
                                            <input type="text" placeholder="e.g. 20000000" value={targetBudget} onChange={(e) => setTargetBudget(e.target.value)} style={{ width: '100px', padding: '5px' }} />
                                            <button onClick={handleAutoFit} className="btn" style={{ backgroundColor: '#f1c40f', color: 'black' }}>Auto Fit</button>
                                        </div>
                                        <div className="control-group">
                                            <label>절사:</label>
                                            <select value={truncationMode} onChange={(e) => setTruncationMode(e.target.value)} className="select-dropdown" style={{ padding: '6px' }}>
                                                <option value="original">없음 (Original)</option>
                                                <option value="thousand">1,000원 단위</option>
                                                <option value="ten_thousand">10,000원 단위</option>
                                                <option value="hundred_thousand">100,000원 단위</option>
                                            </select>
                                        </div>
                                        <div className="control-group">
                                            <button className="btn" onClick={() => setIsEditMode(!isEditMode)}>{isEditMode ? 'Done' : 'Edit'}</button>
                                        </div>
                                        <div className="action-buttons">
                                            <button className="btn btn-download" onClick={handleDownloadPDF}>📥 PDF</button>
                                            <button className="btn btn-send" onClick={() => handleOptionClick("전송해줘")}>🚀 Send Client</button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Global Chatbot */}
                {demoState === 'complete' && <KakaoWidget />}

                {/* Hidden Printable */}
                <PrintableQuote />
            </div>
        </div>
    );
};

export default Dashboard;
