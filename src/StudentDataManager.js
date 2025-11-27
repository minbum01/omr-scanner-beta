import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Users, Database } from 'lucide-react';

/**
 * StudentDataManager
 * 
 * 역할: OMR 스캔 데이터를 받아서
 * 1. 학생 매칭 (student_registry.json 참조)
 * 2. 학생별 누적 데이터 저장 (students/학생ID.json)
 * 3. 시험별 백업 저장 (scanned_data/시험ID.json)
 * 4. 처리된 데이터를 Grading으로 전달
 */
function StudentDataManager({ scannedData, onDataProcessed }) {
  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState(null);

  useEffect(() => {
    if (scannedData && scannedData.results && scannedData.results.length > 0) {
      // ✅ 새로운 처리 시작 시 기존 결과 초기화
      setProcessResult(null);
      processScannedData(scannedData);
    }
  }, [scannedData]);

  const processScannedData = async (data) => {
    setProcessing(true);
    setProcessResult(null);

    try {
      console.log('🔵 [StudentDataManager] 스캔 데이터 처리 시작:', data.results.length, '명');

      // 1. student_registry.json 로드
      const studentRegistry = loadStudentRegistry();

      // 2. 각 학생 데이터 처리
      const processedResults = [];
      let matchedCount = 0;
      let unmatchedCount = 0;

      for (const result of data.results) {
        const processedResult = await processStudentResult(result, studentRegistry, data);
        processedResults.push(processedResult);

        if (processedResult.registered) {
          matchedCount++;
        } else {
          unmatchedCount++;
        }
      }

      // 3. 시험별 백업 저장
      const examId = generateExamId();
      saveScannedDataBackup(examId, {
        ...data,
        results: processedResults,
        examId,
        scanDate: new Date().toISOString()
      });

      // 4. 처리 결과 전달
      const enrichedData = {
        ...data,
        results: processedResults,
        examId,
        scanDate: new Date().toISOString()
      };

      const resultData = {
        success: true,
        totalCount: processedResults.length,
        matchedCount,
        unmatchedCount,
        examId
      };
      
      setProcessResult(resultData);

      // ✅ 3초 후 알림 자동 제거
      setTimeout(() => {
        setProcessResult(null);
      }, 3000);

      // 부모 컴포넌트로 전달
      if (onDataProcessed) {
        onDataProcessed(enrichedData);
      }

      console.log('✅ [StudentDataManager] 처리 완료:', {
        총원: processedResults.length,
        매칭: matchedCount,
        미매칭: unmatchedCount,
        시험ID: examId
      });

    } catch (error) {
      console.error('❌ [StudentDataManager] 처리 실패:', error);
      const errorResult = {
        success: false,
        error: error.message
      };
      setProcessResult(errorResult);
      
      // ✅ 에러 알림도 5초 후 자동 제거
      setTimeout(() => {
        setProcessResult(null);
      }, 5000);
    } finally {
      setProcessing(false);
    }
  };

  const loadStudentRegistry = () => {
    try {
      // ✅ Electron 환경 체크
      const isElectron = window && window.process && window.process.type;
      
      if (isElectron) {
        // Electron 환경 - 파일 시스템 사용
        const fs = window.require('fs');
        const path = window.require('path');
        const { app } = window.require('@electron/remote');
        
        const dataPath = path.join(app.getPath('userData'), 'data');
        const registryPath = path.join(dataPath, 'student_registry.json');

        console.log('📁 [Electron] registry 파일 경로:', registryPath);

        if (fs.existsSync(registryPath)) {
          const data = fs.readFileSync(registryPath, 'utf8');
          const registry = JSON.parse(data);
          console.log('✅ [Electron] student_registry.json 로드 완료:', registry.totalCount, '명');
          return registry;
        } else {
          console.warn('⚠️ [Electron] student_registry.json 없음 - 매칭 불가');
          return { students: [], totalCount: 0 };
        }
      } else {
        // 브라우저 환경 - localStorage 사용
        console.log('🌐 [Browser] localStorage에서 로드 시도');
        const data = localStorage.getItem('student_registry');
        if (data) {
          const registry = JSON.parse(data);
          console.log('✅ [Browser] student_registry.json 로드 완료:', registry.totalCount, '명');
          console.log('✅ [Browser] 첫 번째 학생:', registry.students[0]);
          return registry;
        } else {
          console.warn('⚠️ [Browser] localStorage에 student_registry 없음');
          console.warn('⚠️ 설정 탭에서 CSV를 먼저 업로드하세요!');
          return { students: [], totalCount: 0 };
        }
      }
    } catch (error) {
      console.error('❌ student_registry.json 로드 실패:', error);
      return { students: [], totalCount: 0 };
    }
  };

  const processStudentResult = async (result, registry, scannedData) => {
    try {
      // 생년월일, 연락처 추출
      const birthDate = result.birthDate || '';
      const phone = result.studentId || ''; // OMR에서 "수험번호"로 마킹한 것이 실제로는 연락처

      // 학생 ID 생성
      const studentId = `${birthDate}_${phone}`;

      // ✅ 디버깅 로그 추가
      console.log('🔍 [매칭 시도]', {
        OMR_birthDate: birthDate,
        OMR_phone: phone,
        생성된_studentId: studentId,
        registry_총인원: registry.students.length,
        registry_첫번째학생: registry.students[0]
      });

      // registry에서 매칭 시도
      const matchedStudent = registry.students.find(s => s.studentId === studentId);
      
      // ✅ 매칭 결과 로그
      if (matchedStudent) {
        console.log('✅ 매칭 성공:', matchedStudent.name);
      } else {
        console.log('❌ 매칭 실패:', studentId);
        console.log('📋 등록된 학생 ID 목록:', registry.students.map(s => s.studentId));
      }

      let processedResult = {
        ...result,
        studentId,
        birthDate,
        phone,
        registered: !!matchedStudent,
        name: matchedStudent ? matchedStudent.name : null,
        realName: matchedStudent ? matchedStudent.name : null  // ← 이 줄 추가!
      };

      // 과목 자동 판단 (과목코드 매핑 결과 사용)
      if (result.subjectMapping) {
        const subjects = Object.values(result.subjectMapping);
        processedResult.detectedSubjects = subjects;
        processedResult.detectedMajor = detectMajor(subjects);
      }

      // 학생별 누적 데이터 저장
      if (matchedStudent) {
        await saveStudentData(studentId, matchedStudent.name, processedResult, scannedData);
      } else {
        // 미매칭 학생도 저장 (UNKNOWN_ 접두사)
        const unknownId = `UNKNOWN_${studentId}`;
        await saveStudentData(unknownId, null, processedResult, scannedData);
      }

      return processedResult;

    } catch (error) {
      console.error('❌ 학생 데이터 처리 실패:', error);
      return {
        ...result,
        error: error.message
      };
    }
  };

  const detectMajor = (subjects) => {
    // 키워드 기반 직렬 자동 판단
    const keywords = {
      '일반행정직': ['행정학', '행정법'],
      '세무직': ['세법', '회계학'],
      '관세직': ['관세법', '회계학'],
      '교육행정직': ['교육학', '행정법'],
      '검찰직': ['형법', '형사소송법'],
      '철도경찰': ['형법', '형사소송법'],
      '토목직': ['응용역학', '토질역학', '토목설계'],
      '건축직': ['건축계획', '건축구조'],
      '전산직': ['컴퓨터일반', '정보보호론'],
      '기계직': ['기계일반', '기계설계'],
      '전기직': ['전기이론', '전기기기'],
      '화공직': ['화학공학일반', '공업화학']
    };

    for (const [major, keywordList] of Object.entries(keywords)) {
      if (subjects.some(subject => keywordList.some(keyword => subject.includes(keyword)))) {
        return major;
      }
    }

    return '미분류';
  };

  const saveStudentData = async (studentId, name, resultData, scannedData) => {
    try {
      // ✅ Electron 환경 체크
      const isElectron = window && window.process && window.process.type;
      
      if (!isElectron) {
        // 브라우저 환경에서는 학생별 누적 저장 생략
        console.log('🌐 [Browser] 학생별 데이터 저장 생략 (브라우저 환경)');
        return;
      }
      
      const fs = window.require('fs');
      const path = window.require('path');
      const { app } = window.require('@electron/remote');
      
      const baseStudentsPath = path.join(app.getPath('userData'), 'data', 'students');

// 🆕 매칭 여부에 따라 폴더 분리
const isUnknown = studentId.startsWith('UNKNOWN_');
const studentsPath = path.join(
  baseStudentsPath,
  isUnknown ? 'unmatched' : 'matched'
);

// 폴더 생성 (없으면)
if (!fs.existsSync(studentsPath)) {
  fs.mkdirSync(studentsPath, { recursive: true });
}

const studentFilePath = path.join(studentsPath, `${studentId}.json`);
console.log(`💾 저장 경로: ${isUnknown ? '미매칭' : '매칭'} → ${studentFilePath}`);

      // 기존 데이터 로드
      let studentData = {
        studentId,
        name,
        phone: resultData.phone,
        birthDate: resultData.birthDate,
        registered: resultData.registered,
        examHistory: []
      };

      if (fs.existsSync(studentFilePath)) {
        const existingData = fs.readFileSync(studentFilePath, 'utf8');
        studentData = JSON.parse(existingData);
        
        // 이름 업데이트 (매칭된 경우)
        if (name && !studentData.name) {
          studentData.name = name;
          studentData.registered = true;
        }
      }

      // 점수 계산
      const scores = calculateScores(resultData, scannedData);

      // 🆕 examInfo에서 시험명 생성 (시험명_시험유형_시험일시)
const examInfo = scannedData.examInfo || {};
let baseExamName = '';

if (examInfo.examName || examInfo.examType || examInfo.examDate) {
  const parts = [];
  if (examInfo.examName) parts.push(examInfo.examName);
  if (examInfo.examType) parts.push(examInfo.examType);
  if (examInfo.examDate) parts.push(examInfo.examDate);
  baseExamName = parts.join('_');
} else {
  baseExamName = `${new Date().toISOString().split('T')[0]}_모의고사`;
}

// 🆕 중복 체크 및 번호 부여
let examName = baseExamName;
let suffix = 1;
while (studentData.examHistory.some(exam => exam.examName === examName)) {
  suffix++;
  examName = `${baseExamName}_${suffix}`;
}

// 새 시험 데이터 추가
const examEntry = {
  examId: generateExamId(),
  examName: examName,  // ← 중복 방지된 이름
  scanDate: new Date().toISOString(),
  answers: resultData.answers || {},
  scores,
  totalScore: Object.values(scores).reduce((sum, score) => sum + score, 0),
  detectedSubjects: resultData.detectedSubjects || [],
  detectedMajor: resultData.detectedMajor || '미분류'
};

console.log(`✅ 시험 추가: ${examName}`);
studentData.examHistory.push(examEntry);

      // 통계 업데이트
      studentData.statistics = calculateStatistics(studentData.examHistory);

      // 저장
      fs.writeFileSync(studentFilePath, JSON.stringify(studentData, null, 2), 'utf8');
      
      console.log('✅ 학생 데이터 저장:', studentId, name || '(미매칭)');

    } catch (error) {
      console.error('❌ 학생 데이터 저장 실패:', error);
      throw error;
    }
  };

  const calculateScores = (resultData, scannedData) => {
    // 과목별 점수 계산
    const scores = {};

    if (resultData.subjectMapping && scannedData.regions) {
      const subjectGroups = {};

      // 영역별로 그룹화
      scannedData.regions.forEach(region => {
        if (region.isSubject && region.subjectName) {
          const subject = resultData.subjectMapping[region.name] || region.subjectName;
          if (!subjectGroups[subject]) {
            subjectGroups[subject] = [];
          }
          subjectGroups[subject].push(region);
        }
      });

      // 과목별 점수 계산 (임시 - 정답 데이터 없으므로 더미)
      Object.keys(subjectGroups).forEach(subject => {
        const questionCount = subjectGroups[subject].length;
        // 실제로는 정답과 비교해야 하지만, 지금은 랜덤 점수
        scores[subject] = Math.floor(Math.random() * 40) + 60; // 60~100점
      });
    }

    return scores;
  };

  const calculateStatistics = (examHistory) => {
    if (examHistory.length === 0) {
      return {
        totalExams: 0,
        averageScore: 0,
        bestScore: 0,
        worstScore: 0,
        trend: '없음'
      };
    }

    const scores = examHistory.map(exam => exam.totalScore);
    const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    const best = Math.max(...scores);
    const worst = Math.min(...scores);

    let trend = '없음';
    if (examHistory.length >= 2) {
      const recent = scores[scores.length - 1];
      const previous = scores[scores.length - 2];
      if (recent > previous + 10) trend = '급상승';
      else if (recent > previous) trend = '상승';
      else if (recent < previous - 10) trend = '급하락';
      else if (recent < previous) trend = '하락';
      else trend = '유지';
    }

    return {
      totalExams: examHistory.length,
      averageScore: Math.round(average * 10) / 10,
      bestScore: best,
      worstScore: worst,
      trend
    };
  };

  const saveScannedDataBackup = (examId, data) => {
    try {
      // ✅ Electron 환경 체크
      const isElectron = window && window.process && window.process.type;
      
      if (!isElectron) {
        // 브라우저 환경에서는 시험 백업 생략
        console.log('🌐 [Browser] 시험 백업 저장 생략 (브라우저 환경)');
        return;
      }
      
      const fs = window.require('fs');
      const path = window.require('path');
      const { app } = window.require('@electron/remote');
      
      const scannedDataPath = path.join(app.getPath('userData'), 'data', 'scanned_data');
      
      // scanned_data 폴더 생성 (없으면)
      if (!fs.existsSync(scannedDataPath)) {
        fs.mkdirSync(scannedDataPath, { recursive: true });
      }

      const backupFilePath = path.join(scannedDataPath, `${examId}.json`);
      fs.writeFileSync(backupFilePath, JSON.stringify(data, null, 2), 'utf8');
      
      console.log('✅ 시험 백업 저장:', examId);

    } catch (error) {
      console.error('❌ 시험 백업 저장 실패:', error);
    }
  };

  const generateExamId = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const time = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    return `${year}_${month}${day}_${time}_모의고사`;
  };

  // UI 렌더링 (처리 상태 표시)
  if (!scannedData) {
    return null; // 데이터 없으면 아무것도 표시 안 함
  }

  return (
    <div style={{
      position: 'fixed',
      top: '20px',
      right: '20px',
      zIndex: 9999,
      maxWidth: '400px'
    }}>
      {processing && (
        <div style={{
          padding: '15px',
          backgroundColor: '#dbeafe',
          border: '2px solid #3b82f6',
          borderRadius: '8px',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <Database size={24} color="#3b82f6" className="spin" />
          <div>
            <div style={{ fontWeight: '600', color: '#1e40af', marginBottom: '4px' }}>
              학생 데이터 처리 중...
            </div>
            <div style={{ fontSize: '13px', color: '#3b82f6' }}>
              매칭 및 저장 작업 진행 중
            </div>
          </div>
        </div>
      )}

      {processResult && processResult.success && (
        <div style={{
          padding: '15px',
          backgroundColor: '#d1fae5',
          border: '2px solid #10b981',
          borderRadius: '8px',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
          animation: 'slideIn 0.3s ease-out'
        }}>
          <CheckCircle size={24} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontWeight: '600', color: '#065f46', marginBottom: '8px' }}>
              ✅ 학생 데이터 저장 완료
            </div>
            <div style={{ fontSize: '13px', color: '#047857', lineHeight: '1.6' }}>
              • 전체: {processResult.totalCount}명<br />
              • 매칭 성공: {processResult.matchedCount}명<br />
              • 미매칭: {processResult.unmatchedCount}명<br />
              • 시험 ID: {processResult.examId}
            </div>
            {processResult.unmatchedCount > 0 && (
              <div style={{
                marginTop: '10px',
                padding: '8px',
                backgroundColor: '#fef3c7',
                borderRadius: '4px',
                fontSize: '12px',
                color: '#92400e'
              }}>
                ⚠️ 미매칭 학생은 설정에서 확인 가능
              </div>
            )}
          </div>
        </div>
      )}

      {processResult && !processResult.success && (
        <div style={{
          padding: '15px',
          backgroundColor: '#fee2e2',
          border: '2px solid #ef4444',
          borderRadius: '8px',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px'
        }}>
          <AlertCircle size={24} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontWeight: '600', color: '#991b1b', marginBottom: '4px' }}>
              ❌ 데이터 처리 실패
            </div>
            <div style={{ fontSize: '13px', color: '#dc2626' }}>
              {processResult.error}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideIn {
          from {
            transform: translateX(400px);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

export default StudentDataManager;