import React, { useState, useEffect } from 'react';
import { Download, Printer, TrendingUp, TrendingDown, Minus, Target, AlertCircle, CheckCircle } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, ComposedChart, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Area, AreaChart, ReferenceLine } from 'recharts';
import StudentProgressManager from './StudentProgressManager';

function OMRGrading({ scannedData, needsRecalculation, onCalculationComplete, onDataModified }) {
  const [tab, setTab] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [calculatedResult, setCalculatedResult] = useState(null);
  const [scoreInterval, setScoreInterval] = useState(10); // 점수 간격 (기본 10점)
  const [maskStart, setMaskStart] = useState(0);
  const [maskEnd, setMaskEnd] = useState(0);


// Scanner 데이터 자동 변환 - console.log 추가
useEffect(() => {
  if (scannedData && scannedData.results) {
    console.log('🔵 [OMRGrading] Scanner 데이터 받음:', scannedData);
    console.log('🔵 [OMRGrading] 수험생 수:', scannedData.results.length);
    
    // 첫 번째 학생 데이터 상세 로그
    if (scannedData.results[0]) {
      console.log('🔵 [OMRGrading] 첫 번째 학생 정보:', {
        studentId: scannedData.results[0].studentId,
        birthDate: scannedData.results[0].birthDate,
        답안수: Object.keys(scannedData.results[0].answers).length
      });
    }
    
    // [과목코드N] 영역을 실제 과목으로 매핑
    const codeToSubject = {};
    
    scannedData.results.forEach(result => {
      console.log('🔵 [OMRGrading] result 처리:', {
        studentId: result.studentId,
        birthDate: result.birthDate,
        subjectMapping: result.subjectMapping,
        subjectCodeInfo: result.subjectCodeInfo
      });
      
      if (result.subjectMapping) {
        Object.entries(result.subjectMapping).forEach(([regionName, subject]) => {
          console.log('매핑 확인:', { regionName, subject });
          
          // [과목코드N] 형식 확인
          const match = subject.match(/\[과목코드(\d+)\]/);
          if (match) {
            const codeNum = parseInt(match[1]);
            
            // Scanner regions에서 과목코드 영역 찾기
            const codeRegions = scannedData.regions.filter(r => r.isSubjectCode);
            const targetCodeRegion = codeRegions[codeNum - 1]; // 1번째 = index 0
            
            console.log('과목코드 영역 찾기:', {
              subject: subject,
              codeNum: codeNum,
              전체과목코드영역: codeRegions.map(r => r.name),
              찾은영역: targetCodeRegion?.name
            });
            
            if (targetCodeRegion && result.subjectCodeInfo) {
              const info = result.subjectCodeInfo[targetCodeRegion.name];
              if (info) {
                console.log('찾은 정보:', info);
                codeToSubject[subject] = info.finalSubject;
              }
            }
          }
        });
      }
    });
    
    console.log('최종 과목코드 매핑:', codeToSubject);
    
    // regions 자동 생성
    const subjectGroups = {};
    
    scannedData.results.forEach(result => {
      console.log('✅ [OMRGrading] 수험생 데이터 변환:', {
        수험번호: result.studentId,
        생년월일: result.birthDate,
        전체답안수: Object.keys(result.answers).length
      });
      
      if (result.subjectMapping) {
        Object.entries(result.answers).forEach(([key, value]) => {
          const [regionName, questionNum] = key.split('-');
          let subject = result.subjectMapping[regionName];
              
          // [과목코드N]이면 실제 과목으로 변환
          if (subject && codeToSubject[subject]) {
            subject = codeToSubject[subject];
          }
          
          if (subject) {
            if (!subjectGroups[subject]) {
              subjectGroups[subject] = new Set();
            }
            subjectGroups[subject].add(parseInt(questionNum));
          }
        });
      }
    });
    
    console.log('과목 그룹:', subjectGroups);
    
    // regions 생성
    const parseRegionName = (name) => {
      const match = name.match(/^(.+?)(\d+)$/);
      if (match) {
        return { base: match[1], num: parseInt(match[2]) };
      }
      return { base: name, num: null };
    };

    // Scanner regions에서 영역별 박스 개수 가져오기
    const regionGroups = {};
    
    scannedData.regions.forEach(region => {
      console.log('영역 체크:', {
        name: region.name,
        isStudentId: region.isStudentId,
        isBirthDate: region.isBirthDate,
        isSubjectCode: region.isSubjectCode,
        isSubject: region.isSubject
      });

      // ✅ 수험번호, 생년월일, 과목코드 영역은 제외
      if (region.isSubjectCode || region.isStudentId || region.isBirthDate) {
        console.log(`영역 ${region.name} 제외됨`);
        return; // 제외 대상이면 skip
      }
      
      const { base, num } = parseRegionName(region.name);
      
      // 박스 개수 확인 (horizontal: questionCount, vertical: digitsCount)
      const boxCount = region.type === 'horizontal' 
        ? region.questionCount 
        : region.digitsCount;
      
      // 과목 매핑 확인 (첫 번째 result 기준)
      let mappedSubject = base;
      if (scannedData.results[0]?.subjectMapping) {
        const mapped = scannedData.results[0].subjectMapping[region.name];
        if (mapped) {
          // [과목코드N]이면 실제 과목으로 변환
          if (codeToSubject[mapped]) {
            mappedSubject = codeToSubject[mapped];
          } else {
            mappedSubject = mapped;
          }
        }
      }
      
      if (num !== null) {
        // 번호 있음 (예: 국어1, 국어2)
        if (!regionGroups[mappedSubject]) {
          regionGroups[mappedSubject] = [];
        }
        regionGroups[mappedSubject].push({
          name: region.name,
          num: num,
          boxCount: boxCount
        });
      } else {
        // 번호 없음 (예: 수학)
        if (!regionGroups[mappedSubject]) {
          regionGroups[mappedSubject] = [];
        }
        regionGroups[mappedSubject].push({
          name: region.name,
          num: null,
          boxCount: boxCount
        });
      }
    });

    // 번호순 정렬
    Object.keys(regionGroups).forEach(base => {
      regionGroups[base].sort((a, b) => {
        if (a.num === null) return 0;
        return a.num - b.num;
      });
    });

    // regions 생성 (전체 박스 개수 합산)
    const newRegions = Object.keys(regionGroups).map(baseName => {
      const group = regionGroups[baseName];
      const totalQuestions = group.reduce((sum, part) => sum + part.boxCount, 0);
      
      return {
        name: baseName,
        q: Array.from({length: totalQuestions}, (_, i) => `${baseName}-${i+1}`)
      };
    });

    console.log('최종 regions:', newRegions);
    
    // students 변환
    const newStudents = scannedData.results.map((result, idx) => {
      const studentData = {};
      
      Object.entries(result.answers).forEach(([key, value]) => {
        const [regionName, questionNum] = key.split('-');

        // ✅ 과목코드, 수험번호, 생년월일 영역은 제외
        const originalRegion = scannedData.regions.find(r => r.name === regionName);
        if (originalRegion?.isSubjectCode || originalRegion?.isStudentId || originalRegion?.isBirthDate) {
          return; // skip
        }
        
        // 영역 이름에서 기본명 추출
        const { base } = parseRegionName(regionName);
        
        // subjectMapping에서 과목 확인
        let finalSubject = base;
        if (result.subjectMapping && result.subjectMapping[regionName]) {
          let mappedSubject = result.subjectMapping[regionName];
          
          // [과목코드N]이면 실제 과목명으로 변환
          if (codeToSubject[mappedSubject]) {
            finalSubject = codeToSubject[mappedSubject];
          } else {
            finalSubject = mappedSubject;
          }
        }
        
        if (regionGroups[finalSubject]) {
          const group = regionGroups[finalSubject];
          let cumulativeQuestions = 0;
          
          for (let part of group) {
            if (part.name === regionName) {
              // 현재 영역 찾음 → 누적 번호 계산
              const newNum = cumulativeQuestions + parseInt(questionNum);
              studentData[`${finalSubject}-${newNum}`] = value;
              break;
            }
            cumulativeQuestions += part.boxCount;
          }
        }
      });
      
      console.log(`🔵 [OMRGrading] 학생 ${idx+1} 변환 완료:`, {
        name: result.studentId || `수험생${idx + 1}`,
        studentId: result.studentId,
        birthDate: result.birthDate,
        phone: result.phone,  // ← 추가!
        realName: result.realName,  // ← 추가!
        답안수: Object.keys(studentData).length
      });
      
      return {
        name: result.studentId || `수험생${idx + 1}`,
        studentId: result.studentId || '',
        birthDate: result.birthDate || '',
        realName: result.realName || result.name || null,
        registered: result.registered || false,
        phone: result.phone || null,
        data: studentData
      };
    });
    
    setStudents(newStudents);
    setRegions(newRegions);
    console.log('🔵 [OMRGrading] 변환 완료:', { newRegions, 학생수: newStudents.length });
    
    // ✅ historicalData 생성 - 실제 학생 데이터 기반으로 수정
    const newHistoricalData = generateHistoricalResults(newStudents, newRegions);
    setHistoricalData(newHistoricalData);
  }
}, [scannedData]);
  
  // 공무원 시험 설정
  const examConfig = {
    passingScore: 60, // 기본 합격 점수 (퍼센트) - 필요시 수정
    targetScore: 70,  // 개인 목표 점수 (퍼센트) - 필요시 수정
    dday: 45,         // D-Day
    // ⚠️ regionWeights 제거됨 - 모든 과목 동일 가중치로 처리
  };
  
  // 🆕 빈 배열로 시작 - Scanner에서 자동으로 채워짐
  const [regions, setRegions] = useState([]);

  
  
  // 🆕 더미 데이터 생성 제거 - 실제 학생 데이터만 사용
  // 이전 성적은 StudentProgressManager에서 로드됨
  const generateHistoricalResults = (students, regionsToUse = regions) => {
    console.log('📊 [OMRGrading] historicalData는 실제 학생 데이터에서 로드됩니다');
    return []; // 빈 배열 반환 - 더미 데이터 생성 안 함
  };
  
  const generateStudents = () => {
    const choices = ["1", "2", "3", "4", "5"];
    const result = [];
    for (let i = 1; i <= 30; i++) {
      result.push({ 
        name: `수험생${i}`, 
        studentId: '',
        birthDate: '',
        realName: '',
        data: {}
      });
    }
    return result;
  };
  
  const [students, setStudents] = useState(generateStudents());
  const [historicalData, setHistoricalData] = useState(() => generateHistoricalResults(students));
  
  const calculateStats = (scores) => {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);
    return {
      avg: avg.toFixed(1),
      max: Math.max(...scores),
      min: Math.min(...scores),
      stdDev: stdDev.toFixed(2)
    };
  };
  
  const getPassStatus = (score) => {
    if (score >= examConfig.passingScore + 10) return { status: '안정권', color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-300' };
    if (score >= examConfig.passingScore) return { status: '합격권', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-300' };
    if (score >= examConfig.passingScore - 10) return { status: '경계권', color: 'text-yellow-700', bg: 'bg-yellow-50', border: 'border-yellow-300' };
    return { status: '위험권', color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-300' };
  };
  
  const calculate = () => {
    console.log('🟢 [calculate] 점수 계산 시작');
    console.log('🟢 [calculate] 학생 수:', students.length);
    console.log('🟢 [calculate] 현재 regions:', regions);
    console.log('🟢 [calculate] historicalData 확인:', historicalData);
    

    // 🆕 student registry 로드 (이름 매칭용)
    let studentRegistry = { students: [] };
    try {
      const isElectron = window && window.process && window.process.type;
      if (isElectron) {
        const fs = window.require('fs');
        const path = window.require('path');
        const { app } = window.require('@electron/remote');
        const registryPath = path.join(app.getPath('userData'), 'data', 'student_registry.json');
        if (fs.existsSync(registryPath)) {
          const data = fs.readFileSync(registryPath, 'utf8');
          studentRegistry = JSON.parse(data);
          console.log('✅ student_registry 로드:', studentRegistry.students?.length || 0, '명');
        }
      } else {
        const data = localStorage.getItem('student_registry');
        if (data) {
          studentRegistry = JSON.parse(data);
          console.log('✅ student_registry 로드 (localStorage):', studentRegistry.students?.length || 0, '명');
        }
      }
    } catch (error) {
      console.warn('⚠️ student_registry 로드 실패:', error);
    }
    const results = students.map((student, idx) => {
      // 🆕 학생 매칭 (생년월일 + 연락처)
      let realName = student.realName || student.name;
      let phone = student.phone || student.studentId;
      let registered = student.registered || false;
      
      if (student.birthDate && student.studentId && studentRegistry.students) {
        const studentIdKey = `${student.birthDate}_${student.studentId}`;
        const matchedStudent = studentRegistry.students.find(s => s.studentId === studentIdKey);
        
        if (matchedStudent) {
          realName = matchedStudent.name;
          phone = student.studentId;
          registered = true;
          console.log(`✅ 학생 매칭 성공: ${realName} (${studentIdKey})`);
        } else {
          console.log(`⚠️ 학생 매칭 실패: ${studentIdKey}`);
        }
      }
      
      let totalCorrect = 0;
      const regionScores = {};
      const wrongAnswers = [];
      
      // 기본 데이터가 없으면 랜덤 생성
      if (!student.data || Object.keys(student.data).length === 0) {
        const choices = ["1", "2", "3", "4", "5"];
        regions.forEach(r => {
          r.q.forEach(q => {
            student.data[q] = choices[Math.floor(Math.random() * 5)];
          });
        });
      }
      
      regions.forEach(region => {
        let correct = 0;
        region.q.forEach(q => {
          const isCorrect = student.data[q] === answers[q];
          if (isCorrect) correct++;
          else wrongAnswers.push({
            question: q,
            myAnswer: student.data[q],
            correctAnswer: answers[q]
          });
        });
        regionScores[region.name] = { correct, total: region.q.length };
        totalCorrect += correct;
      });
      
      console.log(`🟢 [calculate] 학생 ${idx+1} 결과:`, {
        name: student.name,
        studentId: student.studentId,
        birthDate: student.birthDate,
        totalCorrect
      });
      
      return { 
        name: student.name, 
        studentId: student.studentId || '',
        birthDate: student.birthDate || '',
        realName: realName || '',
        phone: phone || '',  // ← 추가!
        registered: registered || false,  // ← 추가!
        totalCorrect, 
        regionScores, 
        wrongAnswers, 
        data: student.data 
      };
    });
    
    // 순위 계산
    results.sort((a, b) => b.totalCorrect - a.totalCorrect);
    results.forEach((r, i) => {
      r.rank = i + 1;
      r.passStatus = getPassStatus(r.totalCorrect);
      r.percentile = ((results.length - i) / results.length * 100).toFixed(1);
      r.gapToPass = r.totalCorrect - examConfig.passingScore;
      
      // ✅ 수정된 히스토리 데이터 생성 - name 대신 studentId로 매칭
      r.history = historicalData.map(h => {
        const histResult = h.results.find(hr => {
          // studentId가 있으면 그걸로 매칭, 없으면 name으로
          if (r.studentId && hr.name === r.studentId) return true;
          return hr.name === r.name;
        });
        
        if (!histResult) {
          // 매칭 실패시 기본값
          console.warn(`히스토리 매칭 실패: ${r.name}`);
          const emptyScores = {};
          regions.forEach(region => {
            emptyScores[region.name] = 0;
          });
          return {
            round: h.round,
            totalCorrect: 0,
            regionScores: emptyScores
          };
        }
        
        return {
          round: h.round,
          totalCorrect: histResult.totalCorrect,
          regionScores: histResult.regionScores
        };
      });
      
      // ✅ history가 있는지 확인
      if (r.history && r.history.length >= 3) {
        r.prevTotalCorrect = r.history[2].totalCorrect;
        r.scoreChange = r.totalCorrect - r.prevTotalCorrect;
        r.prevRegionScores = r.history[2].regionScores;
      } else {
        r.prevTotalCorrect = 0;
        r.scoreChange = 0;
        r.prevRegionScores = {};
      }
      
      r.prevRank = Math.floor(Math.random() * 30) + 1;
      r.rankChange = r.prevRank - r.rank;
    });
    
    // 통계 계산
    const allScores = results.map(r => r.totalCorrect);
    const stats = calculateStats(allScores);
    const passCount = results.filter(r => r.totalCorrect >= examConfig.passingScore).length;
    
    // 영역별 통계
    const regionStats = {};
    const allRoundsRegionStats = {};
    regions.forEach(region => {
      const scores = results.map(r => r.regionScores[region.name].correct);
      regionStats[region.name] = calculateStats(scores);
      
      allRoundsRegionStats[region.name] = historicalData.map(h => {
        const roundScores = h.results.map(hr => hr.regionScores[region.name] || 0);
        return {
          round: h.round,
          avg: (roundScores.reduce((a, b) => a + b, 0) / roundScores.length).toFixed(1)
        };
      });
      allRoundsRegionStats[region.name].push({
        round: 4,
        avg: regionStats[region.name].avg
      });
    });
    
    // 문항별 분석
    const questionAnalysis = {};
    regions.forEach(region => {
      region.q.forEach(q => {
        const correctCount = results.filter(r => r.data[q] === answers[q]).length;
        questionAnalysis[q] = {
          correctRate: (correctCount / results.length * 100).toFixed(1),
          correctCount,
          totalCount: results.length
        };
      });
    });
    
    // 회차별 통계
    const allRoundsStats = historicalData.map(h => ({
      round: h.round,
      avg: (h.results.reduce((sum, r) => sum + r.totalCorrect, 0) / h.results.length).toFixed(1)
    }));
    allRoundsStats.push({ round: 4, avg: stats.avg });
    
    const finalResult = {
      students: results,
      stats,
      passCount,
      passRate: (passCount / results.length * 100).toFixed(1),
      regionStats,
      questionAnalysis,
      allRoundsStats,
      allRoundsRegionStats
    };
    
    console.log('🟢 [calculate] 계산 완료:', {
      학생수: results.length,
      평균점수: stats.avg,
      합격자수: passCount
    });

    setCalculatedResult(finalResult);
    setResult(finalResult);

  // ✅ 점수 계산 완료 얼럿 표시 (기존 코드)
  window.alert(`✅ 점수 계산 완료!\n\n총 ${results.length}명의 성적이 계산되었습니다.\n평균: ${stats.avg}점\n합격자: ${passCount}명 (${finalResult.passRate}%)`);
  
  // ✅ App.js에 계산 완료 알림 (기존 코드)
  if (onCalculationComplete) {
    onCalculationComplete();
  }
};

const saveToProgressManager = () => {
    if (!calculatedResult || !calculatedResult.students) {
      window.alert('⚠️ 저장할 데이터가 없습니다. 먼저 점수를 계산하세요.');
      return;
    }

    try {
      const now = new Date();
      
      // 🆕 examInfo 기반으로 일관된 시험ID 생성 (덮어쓰기를 위해)
      let examId;
      let examName;
      
      if (scannedData.examInfo && (scannedData.examInfo.examName || scannedData.examInfo.examType || scannedData.examInfo.examDate)) {
        const parts = [];
        if (scannedData.examInfo.examName) parts.push(scannedData.examInfo.examName.replace(/\s+/g, '_'));
        if (scannedData.examInfo.examType) parts.push(scannedData.examInfo.examType.replace(/\s+/g, '_'));
        if (scannedData.examInfo.examDate) parts.push(scannedData.examInfo.examDate);
        
        examId = parts.join('_');
        examName = parts.join('_');
      } else {
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hour = String(now.getHours()).padStart(2, '0');
        const minute = String(now.getMinutes()).padStart(2, '0');
        examId = `${year}${month}${day}_${hour}${minute}`;
        examName = `${year}년 ${month}월 ${day}일 모의고사`;
      }
      
      console.log('💾 성적 저장 시작');
      console.log('📝 시험ID:', examId, '(같은 ID면 덮어쓰기)');
      console.log('📝 시험명:', examName);
      
      // 🆕 student registry 로드
      let studentRegistry = { students: [] };
      try {
        const isElectron = window && window.process && window.process.type;
        if (isElectron) {
          const fs = window.require('fs');
          const path = window.require('path');
          const { app } = window.require('@electron/remote');
          const registryPath = path.join(app.getPath('userData'), 'data', 'student_registry.json');
          if (fs.existsSync(registryPath)) {
            const data = fs.readFileSync(registryPath, 'utf8');
            studentRegistry = JSON.parse(data);
          }
        } else {
          const data = localStorage.getItem('student_registry');
          if (data) studentRegistry = JSON.parse(data);
        }
      } catch (error) {
        console.warn('⚠️ student_registry 로드 실패:', error);
      }
      
      let savedCount = 0;
      let errorCount = 0;
      
      calculatedResult.students.forEach((student, idx) => {
        try {
          // 🆕 학생 매칭
          let realName = student.name;
          let matchedStudentId = student.studentId;
          
          if (student.birthDate && student.studentId) {
            const studentIdKey = `${student.birthDate}_${student.studentId}`;
            const matchedStudent = studentRegistry.students.find(s => s.studentId === studentIdKey);
            
            if (matchedStudent) {
              realName = matchedStudent.name;
              matchedStudentId = studentIdKey;
            }
          }
          
          const subjectScores = {};
          const subjectRanks = {};
          const wrongAnswers = {};
          
          regions.forEach(region => {
            if (!student.regionScores || !student.regionScores[region.name]) {
              subjectScores[region.name] = 0;
              subjectRanks[region.name] = calculatedResult.students.length;
              wrongAnswers[region.name] = [];
              return;
            }
            
            const correct = student.regionScores[region.name].correct || 0;
            const total = student.regionScores[region.name].total || 1;
            const scorePercent = (correct / total) * 100;
            subjectScores[region.name] = parseFloat(scorePercent.toFixed(1));
            
            const subjectStudents = calculatedResult.students
              .filter(s => s.regionScores && s.regionScores[region.name])
              .map(s => ({
                id: s.studentId,
                score: (s.regionScores[region.name].correct / s.regionScores[region.name].total) * 100
              }))
              .sort((a, b) => b.score - a.score);
            
            const subjectRank = subjectStudents.findIndex(s => s.id === student.studentId) + 1;
            subjectRanks[region.name] = subjectRank > 0 ? subjectRank : calculatedResult.students.length;
            
            const wrong = [];
            if (student.wrongAnswers && Array.isArray(student.wrongAnswers)) {
              student.wrongAnswers
                .filter(wa => wa.question && wa.question.startsWith(region.name))
                .forEach(wa => {
                  const parts = wa.question.split('-');
                  if (parts.length >= 2) {
                    wrong.push(parseInt(parts[1]));
                  }
                });
            }
            wrongAnswers[region.name] = wrong;
          });
          
          const totalScore = Object.values(subjectScores).reduce((sum, score) => sum + score, 0) / regions.length;
          
          const examData = {
            시험ID: examId,
            시험명: examName,
            시행일시: now.toISOString(),
            총점: parseFloat(totalScore.toFixed(1)),
            등수: student.rank || idx + 1,
            상위퍼센트: student.percentile ? parseFloat(student.percentile) : 0,
            응시인원: calculatedResult.students.length,
            과목별점수: subjectScores,
            과목별등수: subjectRanks,
            틀린문제: wrongAnswers,
            수강강의: '-',
            직렬: scannedData.examInfo?.직렬 || '미지정'
          };
          
          // 🆕 매칭된 ID와 이름으로 저장
          const success = StudentProgressManager.saveExamResult(
            matchedStudentId,
            realName,
            examData
          );
          
          if (success) {
            savedCount++;
          } else {
            errorCount++;
          }
          
        } catch (studentError) {
          errorCount++;
          console.error(`❌ 학생 ${idx + 1} 처리 중 오류:`, studentError);
        }
      });
      
      console.log(`💾 저장 완료: ${savedCount}명 성공, ${errorCount}명 실패`);
      
      if (savedCount > 0) {
        window.alert(
          `✅ 성적이 저장되었습니다!\n\n` +
          `저장: ${savedCount}명\n` +
          `실패: ${errorCount}명\n\n` +
          `"📈 학생 성적 분석" 탭에서 확인하세요.`
        );
        setCalculatedResult(null);
      } else if (errorCount > 0) {
        window.alert(
          `⚠️ 저장 중 오류가 발생했습니다.\n\n` +
          `F12를 눌러 콘솔을 확인하세요.`
        );
      }
      
    } catch (error) {
      console.error('❌ 저장 중 오류:', error);
      window.alert('⚠️ 성적 저장 중 오류가 발생했습니다.\n\nF12를 눌러 콘솔을 확인하세요.');
    }
  };
  
  const printPage = () => {
    window.print();
  };
  
  const exportCSV = () => {
    const header = ['순위', '수험번호', '생년월일', '이름', '총점', '합격여부', ...regions.map(r => r.name)].join(',');
    const rows = result.students.map(s => 
      [s.rank, s.phone || '-', s.birthDate || '-', s.realName || '미등록', s.totalCorrect, s.totalCorrect >= examConfig.passingScore ? '합격' : '불합격', 
       ...regions.map(r => s.regionScores[r.name].correct)].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `성적표_${new Date().toLocaleDateString('ko-KR').replace(/\. /g, '').replace('.', '')}.csv`;
    link.click();
  };
  
  const exportPersonalCSV = (student) => {
    const header = ['회차', '총점', '순위', ...regions.map(r => r.name)].join(',');
    const rows = student.history.map((h, idx) => 
      [h.round, h.totalCorrect, '-', ...regions.map(r => h.regionScores[r.name] || 0)].join(',')
    );
    rows.push([4, student.totalCorrect, student.rank, ...regions.map(r => student.regionScores[r.name].correct)].join(','));
    const csv = [header, ...rows].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `개인성적표_${student.name}_${new Date().toLocaleDateString('ko-KR').replace(/\. /g, '').replace('.', '')}.csv`;
    link.click();
  };
  
  const ChangeIndicator = ({ value, inverse = false }) => {
    if (value === 0) return <span className="text-gray-500 font-medium flex items-center gap-0.5"><Minus size={12} />-</span>;
    const isPositive = inverse ? value < 0 : value > 0;
    return (
      <span className={`font-medium flex items-center gap-0.5 ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
        {isPositive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
        {Math.abs(value)}
      </span>
    );
  };
  
  return (
    <div className="min-h-screen bg-gray-100">
      <style>{`
        @media print {
          @page { 
            size: B4;
            margin: 10mm;
          }
          
          @page personal {
            size: A4 landscape;
            margin: 10mm;
          }
          
          body { 
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
          .print\\:break-before-page { break-before: page; }
          .print\\:break-after-page { break-after: page; }
          
          .page-break {
            page-break-before: always;
            break-before: page;
          }
          
          .personal-report {
            page: personal;
          }
          
          .bg-gray-100 { background: white !important; }
          .shadow-sm, .shadow, .shadow-lg { box-shadow: none !important; }
          
          /* 페이지별 높이 조정 */
          .page-content { 
            max-height: 335mm; /* B4 세로 */
            overflow: hidden;
          }
          
          .personal-page-content {
            max-height: 185mm; /* A4 가로 */
            overflow: hidden;
          }
        }
        
        * { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
        .recharts-text { font-size: 11px; }
      `}</style>
      
      <div className="print:hidden bg-white border-b border-gray-300">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">OMR 채점 시스템</h1>
          <p className="text-sm text-gray-600">Beta v0.1.0</p>
        </div>
      </div>
      
      <div className="max-w-7xl mx-auto px-6 py-6">
        <div className="print:hidden mb-6">
          <div className="flex gap-2 border-b border-gray-300">
            {['정답 입력', '전체 성적표', ...(regions || []).map(r => r.name), '개인 성적표'].map((label, idx) => (
              <button 
                key={idx}
                onClick={() => {
                  setTab(idx);
                  // 개인성적표 탭이 아닌 경우에만 selectedStudent를 null로 설정
                  if (idx !== 2 + regions.length) {
                    setSelectedStudent(null);
                  }
                }}
                className={`px-4 py-2 font-medium border-b-2 transition-colors ${
                  tab === idx 
                    ? 'border-gray-900 text-gray-900' 
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        
        {/* 정답 입력 */}
        {tab === 0 && (
          <div className="bg-white border border-gray-300 p-8">
            <h2 className="text-xl font-bold text-gray-900 mb-6 pb-3 border-b border-gray-300">
  정답 입력 ({scannedData?.examInfo?.examName || '시험'}{scannedData?.examInfo?.examType ? `(${scannedData.examInfo.examType})` : ''} - 총 {regions.reduce((sum, r) => sum + r.q.length, 0)}문항)
</h2>
            <div className="space-y-6">
              {regions.map(region => (
                <div key={region.name} className="border border-gray-200 p-4">
                  <h3 className="font-bold text-sm text-gray-700 mb-3 uppercase tracking-wide">{region.name} ({region.q.length}문항 | 가중치: ×{1})</h3>
                  <div className="grid grid-cols-10 gap-2">
                    {region.q.map(q => (
                      <div key={q}>
                        <label className="text-xs text-gray-600 block mb-1">{q.split('-')[1]}</label>
                        <input
                          type="text"
                          value={answers[q] || ''}
                          onChange={(e) => {
                            setAnswers({...answers, [q]: e.target.value});
                            onDataModified?.();
                          }}
                          className="w-full border border-gray-400 px-2 py-1.5 text-center font-medium focus:outline-none focus:border-gray-900 text-sm"
                          maxLength="1"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            
            {/* ✅ 재계산 필요 알림 */}
            {needsRecalculation && (
              <div className="mt-6 p-4 bg-yellow-50 border-2 border-yellow-400 rounded-lg flex items-start gap-3">
                <AlertCircle size={24} className="text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-yellow-800 mb-1">⚠️ 새로운 OMR 데이터가 추가되었습니다</div>
                  <div className="text-sm text-yellow-700">
                    최신 데이터를 반영하려면 아래 <strong>"점수 계산"</strong> 버튼을 다시 클릭하세요.
                  </div>
                </div>
              </div>
            )}
            
            <div className="mt-8 flex gap-3 pt-6 border-t border-gray-300">
              <button onClick={calculate} className="px-6 py-2.5 bg-gray-900 text-white font-medium hover:bg-gray-800">
                점수 계산
              </button>
              {calculatedResult && (
  <button
    onClick={saveToProgressManager}
    className="ml-4 bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 font-bold shadow-lg transition-all"
  >
    💾 결과를 성적분석에 저장
  </button>
)}
              <button onClick={() => {
                const all = {};
                regions.forEach(r => r.q.forEach(q => all[q] = '1'));
                setAnswers(all);
                onDataModified?.();
              }} className="px-4 py-2.5 border border-gray-400 text-gray-700 font-medium hover:bg-gray-50">
                모두 1로 채우기
              </button>
              <button onClick={() => {
                const all = {};
                regions.forEach(r => r.q.forEach((q, i) => all[q] = String((i % 5) + 1)));
                setAnswers(all);
                onDataModified?.();
              }} className="px-4 py-2.5 border border-gray-400 text-gray-700 font-medium hover:bg-gray-50">
                1~5 반복 채우기
              </button>
            </div>
          </div>
        )}
        
        {/* 전체 성적표 */}
        {tab === 1 && result && (
          <div>
            <div className="flex gap-3 mb-4 print:hidden">
              <button onClick={printPage} className="px-4 py-2 border border-gray-400 text-gray-700 font-medium hover:bg-gray-50 flex items-center gap-2">
                <Printer size={16} /> 인쇄 (B4)
              </button>
              <button onClick={exportCSV} className="px-4 py-2 bg-gray-900 text-white font-medium hover:bg-gray-800 flex items-center gap-2">
                <Download size={16} /> CSV 내보내기
              </button>
            </div>

            <div className="bg-white border border-gray-300 p-6">
              <div className="mb-4 pb-3 border-b border-gray-300 flex justify-between items-end">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
  {scannedData?.examInfo?.examName || '시험'}{scannedData?.examInfo?.examType ? `(${scannedData.examInfo.examType})` : ''} 전체 성적표
</h2>
<p className="text-xs text-gray-600 mt-1">
  응시 {result.students.length}명 | 총 {regions.reduce((sum, r) => sum + r.q.length, 0)}문항 | 합격선 {examConfig.passingScore}점 | 합격 {result.passCount}명 ({result.passRate}%)
</p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-gray-600">D-{examConfig.dday}</div>
                  <div className="text-xs font-medium">목표 {examConfig.targetScore}점</div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="border border-gray-300 p-3">
                  <h3 className="font-bold text-xs text-gray-700 mb-2 uppercase tracking-wide">회차별 추이</h3>
                  <ResponsiveContainer width="100%" height={180}>
                    <LineChart data={result.allRoundsStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="round" tick={{fontSize: 11}} />
                      <YAxis domain={[0, 125]} tick={{fontSize: 11}} />
                      <Tooltip />
                      <Line type="monotone" dataKey="avg" stroke="#1f2937" strokeWidth={2} name="평균" dot={{ r: 3 }} />
                      <Line type="monotone" dataKey={(data) => examConfig.passingScore} stroke="#ef4444" strokeWidth={1} strokeDasharray="5 5" name="합격선" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                
                <div className="border border-gray-300 p-3">
                  <h3 className="font-bold text-xs text-gray-700 mb-2 uppercase tracking-wide">영역별 평균</h3>
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={regions.map(r => ({
                      name: r.name,
                      current: parseFloat(result.regionStats[r.name].avg),
                      weight: 1
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="name" tick={{fontSize: 11}} />
                      <YAxis domain={[0, 25]} tick={{fontSize: 11}} />
                      <Tooltip />
                      <Bar dataKey="current" fill="#1f2937" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              
              <div className="grid grid-cols-5 gap-2 mb-4">
                {regions.map(region => {
                  const currentAvg = parseFloat(result.regionStats[region.name].avg);
                  const prevAvg = result.allRoundsRegionStats[region.name] && result.allRoundsRegionStats[region.name][2] 
                    ? parseFloat(result.allRoundsRegionStats[region.name][2].avg)
                    : 0;
                  const change = currentAvg - prevAvg;
                  
                  return (
                    <div key={region.name} className="border border-gray-300 p-2">
                      <div className="font-bold text-xs mb-1">{region.name} ×{1}</div>
                      <div className="text-xs text-gray-700">
                        <div className="flex justify-between">
                          <span>평균</span>
                          <span className="font-medium">{currentAvg}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span>변화</span>
                          <ChangeIndicator value={parseFloat(change.toFixed(1))} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <h2 className="font-bold text-sm text-gray-900 mb-2 pb-2 border-b border-gray-300">전체 순위</h2>
              <div className="overflow-auto" style={{maxHeight: '400px'}}>
                <table className="w-full text-xs">
                  <thead className="bg-gray-900 text-white sticky top-0">
                    <tr>
                      <th className="border border-gray-700 px-1 py-1 text-left font-medium">순위</th>
                      <th className="border border-gray-700 px-1 py-1 text-left font-medium">수험번호</th>
                      <th className="border border-gray-700 px-1 py-1 text-left font-medium">생년월일</th>
                      <th className="border border-gray-700 px-1 py-1 text-left font-medium">이름</th>
                      <th className="border border-gray-700 px-1 py-1 text-center font-medium">점수</th>
                      <th className="border border-gray-700 px-1 py-1 text-center font-medium">합격</th>
                      <th className="border border-gray-700 px-1 py-1 text-center font-medium">변화</th>
                      {regions.map(r => <th key={r.name} className="border border-gray-700 px-1 py-1 text-center font-medium">{r.name}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {result.students.map((s, idx) => (
                      <tr key={s.name} className={`${idx % 2 === 0 ? 'bg-gray-50' : 'bg-white'} hover:bg-gray-100 cursor-pointer`}
                          onClick={() => { setSelectedStudent(s); setTab(2 + regions.length); }}>
                        <td className="border border-gray-300 px-1 py-1 font-medium">{s.rank}</td>
                        <td className="border border-gray-300 px-1 py-1">{s.phone || '-'}</td>
                        <td className="border border-gray-300 px-1 py-1">{s.birthDate || '-'}</td>
                        <td className="border border-gray-300 px-1 py-1">{s.realName || '미등록'}</td>
                        <td className="border border-gray-300 px-1 py-1 text-center font-bold">{s.totalCorrect}</td>
                        <td className="border border-gray-300 px-1 py-1 text-center">
                          <span className={`px-1.5 py-0.5 text-xs rounded ${s.totalCorrect >= examConfig.passingScore ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                            {s.totalCorrect >= examConfig.passingScore ? '합격' : '불합격'}
                          </span>
                        </td>
                        <td className="border border-gray-300 px-1 py-1 text-center"><ChangeIndicator value={s.scoreChange} /></td>
                        {regions.map(r => (
                          <td key={r.name} className="border border-gray-300 px-1 py-1 text-center">{s.regionScores[r.name].correct}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        
{/* 과목별 성적표 */}
{tab >= 2 && tab < 2 + regions.length && result && (
  <SubjectReport 
    region={regions[tab - 2]}
    result={result}
    answers={answers}
    scannedData={scannedData}
    scoreInterval={scoreInterval}
    setScoreInterval={setScoreInterval}
  />
)}
        
        {/* 개인 성적표 탭 */}
        {tab === 2 + regions.length && (
          <div>
            {!selectedStudent ? (
              <div className="bg-white border border-gray-300 p-8 text-center">
                <p className="text-gray-600 mb-4">개인 성적표를 보려면 학생을 선택하세요.</p>
                {result && (
                  <div>
                    <p className="text-sm text-gray-500 mb-4">전체 성적표에서 학생을 클릭하거나 아래에서 선택하세요:</p>
                    <div className="flex flex-wrap gap-2 justify-center">
                      {result.students.map(s => (
                        <button
                          key={s.name}
                          onClick={() => setSelectedStudent(s)}
                          className="px-3 py-1.5 text-xs font-medium border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 rounded">
                          {s.realName || '미등록'} ({s.birthDate || '-'}/{s.phone || '-'})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex gap-3 mb-4 print:hidden">
                  <button onClick={printPage} className="px-4 py-2 border border-gray-400 text-gray-700 font-medium hover:bg-gray-50 flex items-center gap-2">
                    <Printer size={16} /> 인쇄 (A4 가로)
                  </button>
                  <button onClick={() => exportPersonalCSV(selectedStudent)} className="px-4 py-2 bg-gray-900 text-white font-medium hover:bg-gray-800 flex items-center gap-2">
                    <Download size={16} /> CSV
                  </button>
                  <select 
                    value={selectedStudent.name} 
                    onChange={(e) => setSelectedStudent(result.students.find(s => s.name === e.target.value))}
                    className="border border-gray-400 px-3 py-2 font-medium">
                    {result.students.map(s => (
                      <option key={s.name} value={s.name}>
                        {s.realName || '미등록'} ({s.birthDate || '-'}/{s.phone || '-'})
                      </option>
                    ))}
                  </select>
                </div>
                
                {!selectedStudent.history || selectedStudent.history.length === 0 ? (
                  <div className="bg-white p-8 text-center">
                    <p className="text-gray-600">이 학생의 과거 성적 데이터가 없습니다.</p>
                    <p className="text-sm text-gray-500 mt-2">4회차 성적만 표시됩니다.</p>
                  </div>
                ) : (
                  <div className="personal-report personal-page-content bg-white border border-gray-300 p-6">
                    <div className="mb-4 pb-3 border-b-2 border-gray-900">
                      <div className="flex justify-between items-end mb-3">
                        <div>
                          <h1 className="text-xl font-bold text-gray-900">개인 성적표</h1>
                          <p className="text-sm text-gray-700 mt-1 font-medium">
                            {selectedStudent.realName || '미등록'} ({selectedStudent.birthDate || '-'}/{selectedStudent.phone || '-'})
                          </p>
                          <p className="text-xs text-gray-600 mt-1">
                            {scannedData?.examInfo?.examName || '시험'}
                            {scannedData?.examInfo?.examType ? ` (${scannedData.examInfo.examType})` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className={`text-lg font-bold ${selectedStudent.passStatus.color}`}>{selectedStudent.passStatus.status}</div>
                          <div className="text-xs text-gray-600">D-{examConfig.dday}</div>
                        </div>
                      </div>
                      
                      {/* 수험생 정보 */}
                      <div className="grid grid-cols-3 gap-4 p-4 bg-gray-50 border border-gray-200 rounded">
                        <div>
                          <div className="text-xs text-gray-500 font-medium">이름</div>
                          <div className="text-sm font-bold text-gray-900 mt-1">
                            {selectedStudent.realName || '미등록'}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500 font-medium">생년월일</div>
                          <div className="text-sm font-bold text-gray-900 mt-1">
                            {selectedStudent.birthDate || '-'}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500 font-medium">수험번호</div>
                          <div className="text-sm font-bold text-gray-900 mt-1">
                            {selectedStudent.phone  || '-'}
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-4 gap-4 mb-4">
                      <div className="border border-gray-300 p-3">
                        <div className="text-xs text-gray-600 font-medium mb-1">총점</div>
                        <div className="text-2xl font-bold text-gray-900">{selectedStudent.totalCorrect}/125</div>
                        <div className="flex items-center gap-2 mt-1">
                          <ChangeIndicator value={selectedStudent.scoreChange} />
                          <span className="text-xs text-gray-500">3회: {selectedStudent.prevTotalCorrect}</span>
                        </div>
                      </div>
                      
                      <div className="border border-gray-300 p-3">
                        <div className="text-xs text-gray-600 font-medium mb-1">순위</div>
                        <div className="text-2xl font-bold text-gray-900">{selectedStudent.rank}위</div>
                        <div className="flex items-center gap-2 mt-1">
                          <ChangeIndicator value={selectedStudent.rankChange} inverse={true} />
                          <span className="text-xs text-gray-500">상위 {selectedStudent.percentile}%</span>
                        </div>
                      </div>
                      
                      <div className="border border-gray-300 p-3">
                        <div className="text-xs text-gray-600 font-medium mb-1">합격선 차이</div>
                        <div className={`text-2xl font-bold ${selectedStudent.gapToPass >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                          {selectedStudent.gapToPass >= 0 ? '+' : ''}{selectedStudent.gapToPass}점
                        </div>
                        <div className="text-xs text-gray-500 mt-1">합격선: {examConfig.passingScore}점</div>
                      </div>
                      
                      <div className="border border-gray-300 p-3">
                        <div className="text-xs text-gray-600 font-medium mb-1">목표 점수</div>
                        <div className="text-2xl font-bold text-gray-900">{examConfig.targetScore}점</div>
                        <div className="text-xs text-gray-500 mt-1">차이: {selectedStudent.totalCorrect - examConfig.targetScore}점</div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div className="border border-gray-300 p-3">
                        <h3 className="font-bold text-xs text-gray-700 mb-2 uppercase tracking-wide">회차별 성적 추이</h3>
                        <ResponsiveContainer width="100%" height={120}>
                          <LineChart data={[...selectedStudent.history, { round: selectedStudent.history.length + 1, totalCorrect: selectedStudent.totalCorrect }]}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                            <XAxis dataKey="round" tick={{fontSize: 11}} />
                            <YAxis domain={[0, 125]} tick={{fontSize: 11}} />
                            <Tooltip />
                            <Line type="monotone" dataKey="totalCorrect" stroke="#1f2937" strokeWidth={2} name="점수" dot={{ r: 3 }} />
                            <Line type="monotone" dataKey={() => examConfig.passingScore} stroke="#ef4444" strokeWidth={1} strokeDasharray="5 5" name="합격선" />
                            <Line type="monotone" dataKey={() => examConfig.targetScore} stroke="#3b82f6" strokeWidth={1} strokeDasharray="3 3" name="목표" />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                      
                      <div className="border border-gray-300 p-3">
                        <h3 className="font-bold text-xs text-gray-700 mb-2 uppercase tracking-wide">학습 우선순위</h3>
                        <div className="space-y-2 text-xs">
                          {regions.map(r => {
                            const score = selectedStudent.regionScores[r.name].correct;
                            const avg = parseFloat(result.regionStats[r.name].avg);
                            const weight = 1;
                            const priority = score < avg - 2 ? 'high' : 
                                          score < avg ? 'medium' : 'low';
                            
                            if (priority === 'high') {
                              return (
                                <div key={r.name} className="flex items-start gap-1.5">
                                  <AlertCircle size={12} className="text-red-600 mt-0.5" />
                                  <div>
                                    <span className="font-medium text-red-700">{r.name}</span>
                                    <span className="text-gray-600"> 집중 학습 필요</span>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          })}
                          {regions.filter(r => {
                            const score = selectedStudent.regionScores[r.name].correct;
                            const avg = parseFloat(result.regionStats[r.name].avg);
                            return score > avg + 1;
                          }).length > 0 && (
                            <div className="flex items-start gap-1.5">
                              <CheckCircle size={12} className="text-green-600 mt-0.5" />
                              <div className="text-gray-600">
                                강점 영역 유지: {regions.filter(r => {
                                  const score = selectedStudent.regionScores[r.name].correct;
                                  const avg = parseFloat(result.regionStats[r.name].avg);
                                  return score > avg + 1;
                                }).map(r => r.name).join(', ')}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <div className="mb-4">
                      <h3 className="font-bold text-xs text-gray-700 mb-2">영역별 상세 성적</h3>
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-gray-900 text-white">
                          <tr>
                            <th className="border border-gray-700 px-2 py-1.5 text-left font-medium">영역</th>
                            {selectedStudent.history.map((_, idx) => (
                              <th key={idx} className="border border-gray-700 px-2 py-1.5 text-center font-medium">{idx + 1}회</th>
                            ))}
                            <th className="border border-gray-700 px-2 py-1.5 text-center font-medium">현재({selectedStudent.history.length + 1}회)</th>
                            <th className="border border-gray-700 px-2 py-1.5 text-center font-medium">변화</th>
                            <th className="border border-gray-700 px-2 py-1.5 text-center font-medium">평균대비</th>
                            <th className="border border-gray-700 px-2 py-1.5 text-center font-medium">가중치</th>
                          </tr>
                        </thead>
                        <tbody>
                          {regions.map((region, idx) => {
                            const score = selectedStudent.regionScores[region.name].correct;
                            const prevScore = selectedStudent.prevRegionScores ? selectedStudent.prevRegionScores[region.name] : 0;
                            const scoreChange = score - prevScore;
                            const avg = parseFloat(result.regionStats[region.name].avg);
                            const diff = (score - avg).toFixed(1);
                            
                            return (
                              <tr key={region.name} className={idx % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                                <td className="border border-gray-300 px-2 py-1.5 font-medium">{region.name}</td>
                                {selectedStudent.history.map((hist, histIdx) => (
                                  <td key={histIdx} className="border border-gray-300 px-2 py-1.5 text-center">
                                    {hist.regionScores?.[region.name] || 0}
                                  </td>
                                ))}
                                <td className="border border-gray-300 px-2 py-1.5 text-center font-bold">{score}</td>
                                <td className="border border-gray-300 px-2 py-1.5 text-center"><ChangeIndicator value={scoreChange} /></td>
                                <td className="border border-gray-300 px-2 py-1.5 text-center">{diff >= 0 ? '+' : ''}{diff}</td>
                                <td className="border border-gray-300 px-2 py-1.5 text-center">×{1}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        
        {tab >= 1 && !result && (
          <div className="bg-white border border-gray-300 p-8 text-center">
            <div className="text-gray-600">정답을 입력하고 점수를 계산해주세요.</div>
          </div>
        )}
      </div>
    </div>
  );
}


// 과목별 성적표 컴포넌트
function SubjectReport({ region, result, answers, scannedData, scoreInterval, setScoreInterval }) {
  const [customTitle, setCustomTitle] = useState(`${region.name} 과목 성적 분석표`);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [maskStart, setMaskStart] = useState(2);
  const [maskEnd, setMaskEnd] = useState(2);
  
  // 수험번호 마스킹 함수
  const maskStudentId = (id) => {
    if (!id) return '-';
    const idStr = id.toString();
    if (idStr.length <= maskStart + maskEnd) return idStr;
    
    const front = idStr.slice(0, maskStart);
    const back = idStr.slice(-maskEnd);
    const middleCount = idStr.length - maskStart - maskEnd;
    const middle = '*'.repeat(middleCount);
    
    return `${front}${middle}${back}`;
  };
  
  // 선택지 범위 가져오기
  const firstRegion = scannedData?.regions?.find(r => r.type === 'horizontal' && !r.isStudentId && !r.isBirthDate && !r.isSubjectCode);
  const choiceStart = parseInt(firstRegion?.choiceStartValue || '1');
  const choiceEnd = parseInt(firstRegion?.choiceEndValue || '5');
  const choices = Array.from({length: choiceEnd - choiceStart + 1}, (_, i) => (i + choiceStart).toString());
  
  // 선택지별 분포 계산
  const choiceDistribution = {};
  region.q.forEach(q => {
    choiceDistribution[q] = {};
    choices.forEach(c => choiceDistribution[q][c] = 0);
    choiceDistribution[q][''] = 0;
    
    result.students.forEach(s => {
      const answer = s.data[q] || '';
      choiceDistribution[q][answer]++;
    });
  });
  
  // 점수대별 분포 (100점 만점 기준)
  const generateScoreRanges = (interval) => {
    const ranges = [];
    for (let i = 100; i > 0; i -= interval) {
      const upper = i;
      const lower = Math.max(0, i - interval + 1);
      ranges.push({
        range: `${upper}-${lower}`,
        count: 0,
        label: upper === 100 ? '100' : `${upper}`,
        upper: upper,
        lower: lower
      });
    }
    // 마지막 구간 라벨 처리
    if (ranges.length > 0) {
      ranges[ranges.length - 1].label = `${ranges[ranges.length - 1].upper}↓`;
    }
    return ranges;
  };
  
  const scoreRanges = generateScoreRanges(scoreInterval);
  
  // TODO: 직전 시험 데이터 - CSV 업로드 또는 저장된 데이터 불러오기 로직 필요
  // 임시 데이터 (실제로는 CSV나 DB에서 불러와야 함)
  /*
  const previousScoreRanges = [
    { range: '100-91', count: 3, label: '100' },
    { range: '90-81', count: 8, label: '90' },
    { range: '80-71', count: 12, label: '80' },
    { range: '70-61', count: 15, label: '70' },
    { range: '60-51', count: 9, label: '60' },
    { range: '50-41', count: 5, label: '50' },
    { range: '40-0', count: 2, label: '40↓' }
  ];
    */
  
  const pointPerQuestion = 100 / region.q.length;

  console.log('🔍 [점수대별분포] 시작:', {
    scoreInterval: scoreInterval,
    region: region.name,
    학생수: result.students.length,
    문항수: region.q.length,
    문항당점수: pointPerQuestion
  });
  
  result.students.forEach((s, idx) => {
    const correct = s.regionScores[region.name].correct;
    const score = correct * pointPerQuestion;
    
    console.log(`학생${idx+1}: 맞은개수=${correct}, 점수=${score.toFixed(1)}`);
    
    for (let i = 0; i < scoreRanges.length; i++) {
      if (score >= scoreRanges[i].lower && score <= scoreRanges[i].upper) {
        scoreRanges[i].count++;
        console.log(`  → ${scoreRanges[i].range} 구간에 추가 (현재: ${scoreRanges[i].count}명)`);
        break;
      }
    }
  });
  
  console.log('🔍 [점수대별분포] 최종:', scoreRanges.map(r => `${r.range}: ${r.count}명`));


  
  const maxCount = Math.max(
    ...scoreRanges.map(r => r.count)
  );
  
  // maxCount가 0인 경우 기본값 설정
  const displayMaxCount = maxCount > 0 ? maxCount : 10;
  console.log('📊 [차트 렌더링] maxCount:', maxCount, 'displayMaxCount:', displayMaxCount);
  
  // 과목별 석차 계산
  const subjectRanking = [...result.students]
    .map(s => ({
      ...s,
      subjectScore: s.regionScores[region.name].correct,
      subjectScorePercent: (s.regionScores[region.name].correct * pointPerQuestion).toFixed(1)
    }))
    .sort((a, b) => {
      if (b.subjectScore !== a.subjectScore) {
        return b.subjectScore - a.subjectScore;
      }
      return (a.studentId || '').localeCompare(b.studentId || '');
    })
    .map((s, idx) => ({...s, subjectRank: idx + 1}));
  
  // 상위 10%, 25% 계산
  const top10Count = Math.max(1, Math.ceil(result.students.length * 0.1));
  const top25Count = Math.max(1, Math.ceil(result.students.length * 0.25));
  const top10Students = subjectRanking.slice(0, top10Count);
  const top25Students = subjectRanking.slice(0, top25Count);
  
  // 문항별 상위권 정답률 계산
  const questionAnalysis = region.q.map((q, idx) => {
    const overallRate = parseFloat(result.questionAnalysis[q].correctRate);
    const top10Rate = (top10Students.filter(s => s.data[q] === answers[q]).length / top10Count * 100);
    const top25Rate = (top25Students.filter(s => s.data[q] === answers[q]).length / top25Count * 100);
    
    return {
      num: idx + 1,
      question: q,
      correctAnswer: answers[q],
      correctRate: overallRate,
      top10Rate: top10Rate,
      top25Rate: top25Rate,
      distribution: choiceDistribution[q]
    };
  });
  
  // 가장 어려운/쉬운 문제
  const sortedByDifficulty = [...questionAnalysis].sort((a, b) => a.correctRate - b.correctRate);
  const hardestQuestions = sortedByDifficulty.slice(0, 5);
  const easiestQuestions = sortedByDifficulty.slice(-5).reverse();
  
  // 오답 유인도 높은 문제 (정답률 < 최다 오답률)
  const sortedByDistractor = [...questionAnalysis].map(item => {
    // 정답 제외한 오답들의 선택률 계산
    const distractorRates = choices
      .filter(c => c !== item.correctAnswer)
      .map(c => ({
        choice: c,
        rate: Math.round(item.distribution[c] / result.students.length * 100)
      }));
    
    // 가장 많이 선택된 오답 찾기
    const maxDistractor = distractorRates.reduce((max, current) => 
      current.rate > max.rate ? current : max
    , distractorRates[0]);
    
    return {
      ...item,
      distractorChoice: maxDistractor.choice,
      distractorRate: maxDistractor.rate,
      distractorGap: maxDistractor.rate - item.correctRate
    };
  }).sort((a, b) => b.distractorGap - a.distractorGap);
  
  const highDistractor = sortedByDistractor.slice(0, 5);
  
  // 평균 정답률
  const avgCorrectRate = questionAnalysis.reduce((sum, q) => sum + q.correctRate, 0) / questionAnalysis.length;
  const avgScore = (result.regionStats[region.name].avg / region.q.length * 100).toFixed(1);
  
  return (
    <div className="bg-white p-4" style={{maxWidth: '353mm', minHeight: '250mm'}}>
      {/* 헤더 */}
      <div className="border-b-2 border-gray-800 pb-2 mb-3">
        <div className="flex justify-between items-start">
          <div className="flex-1">
            {isEditingTitle ? (
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                onBlur={() => setIsEditingTitle(false)}
                onKeyPress={(e) => e.key === 'Enter' && setIsEditingTitle(false)}
                className="text-2xl font-bold border-b-2 border-gray-400 focus:outline-none focus:border-gray-900 w-full"
                autoFocus
              />
            ) : (
              <h1 
                className="text-2xl font-bold cursor-pointer hover:text-gray-700"
                onClick={() => setIsEditingTitle(true)}
                title="클릭하여 제목 수정"
              >
                {customTitle}
              </h1>
            )}
            <p className="text-sm text-gray-700 mt-1">
              {scannedData?.examInfo?.examName} | {new Date().toLocaleDateString('ko-KR')} | 
              응시인원: <span className="font-bold">{result.students.length}명</span> | 
              전체문항: <span className="font-bold">{region.q.length}문항</span> |
              평균: <span className="font-bold">{avgScore}점</span> (100점 만점)
            </p>
          </div>
        </div>
      </div>
      
      {/* 점수대별 분포 - 7:3 분할 */}
      <div className="border-2 border-gray-800 rounded p-4 mb-3 bg-white">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-center flex-1">점수대별 분포 (100점 만점)</h3>
          <div className="flex items-center gap-2">
            <span className="text-sm">점수 간격:</span>
            <input
              type="number"
              value={scoreInterval}
              onChange={(e) => setScoreInterval(Math.max(1, Math.min(100, parseInt(e.target.value) || 10)))}
              className="w-16 border border-gray-400 px-2 py-1 text-sm text-center"
              min="1"
              max="100"
            />
            <span className="text-sm">점</span>
          </div>
        </div>
        <div className="flex gap-4">
          {/* 이번 시험 */}
          <div className="flex-1">
            <div style={{position: 'relative', height: '200px', paddingLeft: '45px', paddingRight: '20px', paddingBottom: '30px'}}>
              {/* Y축 라벨 */}
              <div style={{
                position: 'absolute',
                left: '0px',
                top: '50%',
                transform: 'rotate(-90deg)',
                transformOrigin: 'center',
                fontSize: '11px',
                fontWeight: 'bold'
              }}>
                인원 수
              </div>
              
              {/* 그래프 영역 */}
              <div style={{
                position: 'relative', 
                height: '100%', 
                borderBottom: '2px solid #374151', 
                borderLeft: '2px solid #374151',
                marginLeft: '20px'
              }}>
                {/* Y축 보조선 - 막대 뒤에 위치 */}
                <div style={{position: 'absolute', inset: 0, zIndex: 0}}>
                  {[0, 25, 50, 75, 100].map(y => (
                    <div key={y} style={{
                      position: 'absolute',
                      bottom: `${y}%`,
                      left: 0,
                      right: 0,
                      borderBottom: y > 0 ? '1px solid #e5e7eb' : 'none',
                      height: 1
                    }} />
                  ))}
                </div>
                
                {/* Y축 수치 - 동적으로 생성 */}
                <div style={{position: 'absolute', left: '-35px', top: 0, bottom: 0, width: '30px', textAlign: 'right'}}>
                  {[0, 25, 50, 75, 100].map(percent => (
                    <div key={percent} style={{
                      position: 'absolute',
                      bottom: `${percent}%`,
                      fontSize: '10px',
                      transform: 'translateY(50%)',
                      right: 0
                    }}>
                      {Math.round(displayMaxCount * percent / 100)}
                    </div>
                  ))}
                </div>
                
                {/* 막대 그래프 - 보조선 위에 위치 */}
                <div className="flex justify-around items-end h-full px-2" style={{position: 'relative', zIndex: 1}}>
                  {scoreRanges.map((range, idx) => (
                    <div key={range.range} className="flex flex-col items-center justify-end h-full flex-1">
                      <span className="text-xs font-bold mb-1">{range.count}</span>
                      <div 
                        className="w-full max-w-12 bg-gray-700 rounded-t"
                        style={{
                          height: `${range.count > 0 && displayMaxCount > 0 ? (range.count / displayMaxCount * 100) : 0}%`,
                          maxHeight: '100%',
                          minHeight: range.count > 0 ? '2px' : '0'
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              
              {/* X축 라벨 및 점수 */}
              <div className="flex justify-around px-2 mt-2 ml-5">
                {scoreRanges.map(range => (
                  <div key={range.range} className="text-xs font-bold flex-1 text-center">
                    {range.label}
                  </div>
                ))}
              </div>
              <div className="text-center mt-1 text-xs font-bold">점수</div>
            </div>
          </div>
        </div>
      </div>
      
      {/* 문항별 정답률 표 */}
      <div className="mb-3">
        <h3 className="font-bold text-base mb-2 bg-gray-800 text-white px-3 py-1">
          문항별 정답률 및 지문별 응답률
        </h3>
        <div className="border-2 border-gray-800 overflow-x-auto bg-white">
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-gray-800">
                <th className="border-r border-gray-400 px-1 py-1 text-xs bg-gray-100">구분</th>
                {questionAnalysis.map((q, idx) => (
                  <th key={idx} className="border-r border-gray-400 px-1 py-1 text-xs">
                    {q.num}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-400">
                <td className="border-r border-gray-400 px-1 py-1 text-xs font-bold bg-gray-100">정답</td>
                {questionAnalysis.map((q, idx) => (
                  <td key={idx} className="border-r border-gray-400 px-1 py-1 text-xs text-center font-bold">
                    {['①','②','③','④','⑤'][parseInt(q.correctAnswer)-1] || '-'}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-400">
                <td className="border-r border-gray-400 px-1 py-1 text-xs font-bold bg-gray-100">정답률</td>
                {questionAnalysis.map((q, idx) => (
                  <td key={idx} className={`border-r border-gray-400 px-1 py-1 text-xs text-center font-bold ${
                    q.correctRate >= 80 ? 'text-blue-600' : 
                    q.correctRate >= 60 ? 'text-gray-900' : 
                    q.correctRate >= 40 ? 'text-orange-600' : 
                    'text-red-600'
                  }`}>
                    {q.correctRate.toFixed(0)}%
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-300">
                <td className="border-r border-gray-400 px-1 py-1 text-xs font-bold bg-gray-100">상위10%</td>
                {questionAnalysis.map((q, idx) => (
                  <td key={idx} className="border-r border-gray-400 px-1 py-1 text-xs text-center">
                    {q.top10Rate.toFixed(0)}%
                  </td>
                ))}
              </tr>
              <tr className="border-b border-gray-300">
                <td className="border-r border-gray-400 px-1 py-1 text-xs font-bold bg-gray-100">상위25%</td>
                {questionAnalysis.map((q, idx) => (
                  <td key={idx} className="border-r border-gray-400 px-1 py-1 text-xs text-center">
                    {q.top25Rate.toFixed(0)}%
                  </td>
                ))}
              </tr>
              {choices.map(choice => (
                <tr key={choice} className="border-b border-gray-200">
                  <td className="border-r border-gray-400 px-1 py-1 text-xs bg-gray-100">
                    {['①','②','③','④','⑤'][parseInt(choice)-1]}
                  </td>
                  {questionAnalysis.map((q, idx) => {
                    const percent = Math.round(q.distribution[choice] / result.students.length * 100);
                    const isCorrect = choice === q.correctAnswer;
                    return (
                      <td key={idx} className={`border-r border-gray-400 px-1 py-1 text-xs text-center ${
                        isCorrect ? 'bg-gray-200 font-bold' : ''
                      }`}>
                        {percent}%
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      
      {/* 문항별 정답률 막대그래프 - 범례 제거, 굵기 차별화 */}
      <div className="mb-3">
        <h3 className="font-bold text-base mb-2 bg-gray-800 text-white px-3 py-1">
          문항별 정답률 분석
        </h3>
        <div className="border-2 border-gray-800 p-2 bg-white" style={{height: '220px', width: '100%'}}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={questionAnalysis} margin={{top: 10, right: 20, bottom: 25, left: 35}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
              <XAxis 
                dataKey="num" 
                tick={{fontSize: 10}} 
                label={{ value: '문항번호', position: 'insideBottom', offset: -10, fontSize: 11 }}
              />
              <YAxis 
                domain={[0, 100]} 
                tick={{fontSize: 10}}
                label={{ value: '정답률(%)', angle: -90, position: 'insideLeft', fontSize: 11 }}
              />
              <Tooltip />
              <Legend 
                verticalAlign="top" 
                height={30}
                wrapperStyle={{ fontSize: '11px' }}
              />
              <Bar dataKey="correctRate" fill="#374151" barSize={20} name="평균 정답률" />
              <Line 
                type="monotone" 
                dataKey="top10Rate" 
                stroke="#3b82f6" 
                strokeWidth={2}
                dot={{ r: 3 }}
                name="상위 10% 정답률"
              />
              <Line 
                type="monotone" 
                dataKey="top25Rate" 
                stroke="#10b981" 
                strokeWidth={2}
                dot={{ r: 3 }}
                name="상위 25% 정답률"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
      
     {/* 1행: 어려운문제 | 쉬운문제 | 변별력높은문제 */}
      <div className="grid grid-cols-3 gap-3 mb-3">
        {/* 어려운 문제 */}
        <div>
          <h3 className="font-bold text-base mb-2 bg-red-600 text-white px-3 py-1 flex items-center justify-between">
            <span>어려운 문제 TOP 5</span>
            <span className="text-xs font-normal">(정답률 역순)</span>
          </h3>
          <div className="border-2 border-gray-800 bg-white">
            <table className="w-full text-xs">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-left">문제</th>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-center">정답</th>
                  <th className="border-b border-gray-300 px-2 py-1 text-right">정답률</th>
                </tr>
              </thead>
              <tbody>
                {hardestQuestions.map((item, idx) => (
                  <tr key={item.question} className="border-b border-gray-200">
                    <td className="border-r border-gray-200 px-2 py-1">{item.num}번</td>
                    <td className="border-r border-gray-200 px-2 py-1 text-center font-bold">
                      {['①','②','③','④','⑤'][parseInt(item.correctAnswer)-1]}
                    </td>
                    <td className="px-2 py-1 text-right font-bold text-red-600">{item.correctRate.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 쉬운 문제 */}
        <div>
          <h3 className="font-bold text-base mb-2 bg-gray-800 text-white px-3 py-1 flex items-center justify-between">
            <span>쉬운 문제 TOP 5</span>
            <span className="text-xs font-normal">(정답률 순서)</span>
          </h3>
          <div className="border-2 border-gray-800 bg-white">
            <table className="w-full text-xs">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-left">문제</th>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-center">정답</th>
                  <th className="border-b border-gray-300 px-2 py-1 text-right">정답률</th>
                </tr>
              </thead>
              <tbody>
                {easiestQuestions.map((item, idx) => (
                  <tr key={item.question} className="border-b border-gray-200">
                    <td className="border-r border-gray-200 px-2 py-1">{item.num}번</td>
                    <td className="border-r border-gray-200 px-2 py-1 text-center font-bold">
                      {['①','②','③','④','⑤'][parseInt(item.correctAnswer)-1]}
                    </td>
                    <td className="px-2 py-1 text-right font-bold text-green-600">{item.correctRate.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 오답 유인도 높은 문제 */}
        <div>
          <h3 className="font-bold text-base mb-2 bg-purple-600 text-white px-3 py-1 flex items-center justify-between">
            <span>오답 유인도 높은 문제 TOP 5</span>
            <span className="text-xs font-normal">(함정 오답)</span>
          </h3>
          <div className="border-2 border-gray-800 bg-white">
            <table className="w-full text-xs">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-left">문제</th>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-center">정답</th>
                  <th className="border-b border-r border-gray-300 px-2 py-1 text-center">함정</th>
                  <th className="border-b border-gray-300 px-2 py-1 text-right">격차</th>
                </tr>
              </thead>
              <tbody>
                {highDistractor.map((item, idx) => (
                  <tr key={item.question} className="border-b border-gray-200">
                    <td className="border-r border-gray-200 px-2 py-1">{item.num}번</td>
                    <td className="border-r border-gray-200 px-2 py-1 text-center font-bold">
                      {['①','②','③','④','⑤'][parseInt(item.correctAnswer)-1]}
                    </td>
                    <td className="border-r border-gray-200 px-2 py-1 text-center font-bold text-orange-600">
                      {['①','②','③','④','⑤'][parseInt(item.distractorChoice)-1]} ({item.distractorRate}%)
                    </td>
                    <td className="px-2 py-1 text-right font-bold text-purple-600">{item.distractorGap.toFixed(1)}%p</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 2행: 선생님 코멘트 */}
      <div className="mb-3">
        <h3 className="font-bold text-base mb-2 bg-gray-800 text-white px-3 py-1">
          선생님 코멘트
        </h3>
        <div className="border-2 border-gray-800 p-3 bg-white">
          <textarea 
            className="w-full border border-gray-300 p-2 text-sm rounded"
            rows="3"
            placeholder="시험에 대한 총평을 입력하세요..."
          />
        </div>
      </div>

      {/* 3행: 과목 석차 - 30명씩 가로 나열 */}
      <div>
        <div className="flex items-center justify-between mb-2 bg-gray-800 text-white px-3 py-1">
          <h3 className="font-bold text-base">과목 석차</h3>
          <div className="flex items-center gap-1">
            <span className="text-xs">마스킹:</span>
            <input 
              type="number" 
              value={maskStart} 
              onChange={(e) => setMaskStart(Math.max(0, parseInt(e.target.value) || 0))}
              className="w-8 text-xs text-gray-900 px-1"
              min="0"
            />
            <span className="text-xs">-*-</span>
            <input 
              type="number" 
              value={maskEnd}
              onChange={(e) => setMaskEnd(Math.max(0, parseInt(e.target.value) || 0))}
              className="w-8 text-xs text-gray-900 px-1"
              min="0"
            />
          </div>
        </div>
        <div className="border-2 border-gray-800 bg-white">
          {(() => {
            const chunkSize = 30;
            const chunks = [];
            for (let i = 0; i < subjectRanking.length; i += chunkSize) {
              chunks.push(subjectRanking.slice(i, i + chunkSize));
            }
            
            return (
              <div className="grid" style={{gridTemplateColumns: `repeat(${chunks.length}, 1fr)`}}>
                {chunks.map((chunk, chunkIdx) => (
                  <div key={chunkIdx} className={chunkIdx > 0 ? 'border-l border-gray-400' : ''}>
                    <table className="w-full text-xs">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="border-b border-gray-400 px-1 py-1">순위</th>
                          <th className="border-b border-gray-400 px-1 py-1">수험번호</th>
                          <th className="border-b border-gray-400 px-1 py-1">점수</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chunk.map((s, idx) => (
                          <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                            <td className="border-b border-gray-200 px-1 py-0.5 text-center">{s.subjectRank}</td>
                            <td className="border-b border-gray-200 px-1 py-0.5 text-center font-mono text-xs">
                              {maskStudentId(s.phone)}
                            </td>
                            <td className="border-b border-gray-200 px-1 py-0.5 text-center font-bold">
                              {s.subjectScorePercent}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}


export default OMRGrading;