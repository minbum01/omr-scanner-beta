/**
 * StudentProgressManager.js
 * 학생별 성적 데이터를 누적 저장하고 관리하는 모듈
 */

// Electron 환경 체크
const isElectron = () => {
  try {
    return !!(window.require);
  } catch {
    return false;
  }
};

class StudentProgressManager {
  constructor() {
    this.fs = null;
    this.path = null;
    this.app = null;
    this.dataPath = null;
    
    if (isElectron()) {
      this.fs = window.require('fs');
      this.path = window.require('path');
      this.app = window.require('@electron/remote').app;
      this.dataPath = this.path.join(this.app.getPath('userData'), 'data', 'students');
      
      // students 폴더 생성
      if (!this.fs.existsSync(this.dataPath)) {
        this.fs.mkdirSync(this.dataPath, { recursive: true });
        console.log('✅ students 폴더 생성:', this.dataPath);
      }
    }
  }

  /**
   * 시험 결과를 학생 파일에 저장
   * @param {string} studentId - 학생 ID
   * @param {object} examData - 시험 데이터
   * @param {string} examData.시험ID - 시험 ID (예: "2024_1회_모의고사")
   * @param {string} examData.시험명 - 시험명
   * @param {Date|string} examData.시행일시 - 시험 시행 일시
   * @param {number} examData.총점 - 총점
   * @param {number} examData.등수 - 등수
   * @param {number} examData.상위퍼센트 - 상위 퍼센트
   * @param {number} examData.응시인원 - 응시 인원
   * @param {object} examData.과목별점수 - 과목별 점수 객체
   * @param {object} examData.과목별등수 - 과목별 등수 객체
   * @param {object} examData.틀린문제 - 과목별 틀린 문제 번호 배열
   * @param {string} examData.수강강의 - 수강 강의명
   */
  saveExamResult(studentId, studentName, examData) {
  if (!isElectron()) {
    console.error('❌ Electron 환경에서만 사용 가능합니다.');
    return false;
  }

  try {
    const filePath = this.path.join(this.dataPath, `${studentId}.json`);
    let studentData;

    // 기존 파일이 있으면 로드
    if (this.fs.existsSync(filePath)) {
      const fileContent = this.fs.readFileSync(filePath, 'utf8');
      studentData = JSON.parse(fileContent);
      
      // 🆕 exams 배열이 없으면 생성
      if (!studentData.exams) {
        studentData.exams = [];
      }
      
      // 🆕 통계 객체가 없으면 생성
      if (!studentData.통계) {
        studentData.통계 = {
          총응시횟수: 0,
          평균점수: 0,
          최고점수: 0,
          최저점수: 0,
          성장률: 0,
          성장패턴: '데이터부족',
          강점과목: '-'
        };
      }
      
    } else {
      // 새 학생 데이터 초기화
      studentData = {
        studentId: studentId,
        studentName: studentName,
        직렬: examData.직렬 || '미지정',
        등록일: new Date().toISOString(),
        exams: [],  // 🆕 빈 배열 초기화
        통계: {
          총응시횟수: 0,
          평균점수: 0,
          최고점수: 0,
          최저점수: 0,
          성장률: 0,
          성장패턴: '데이터부족',
          강점과목: '-'
        }
      };
    }

    // 🆕 안전 체크: exams가 배열인지 확인
    if (!Array.isArray(studentData.exams)) {
      studentData.exams = [];
    }

    // 중복 시험 체크 (같은 시험ID가 있으면 업데이트)
    const existingIndex = studentData.exams.findIndex(
      exam => exam.시험ID === examData.시험ID
    );

    const examRecord = {
      시험ID: examData.시험ID,
      시험명: examData.시험명 || examData.시험ID,
      시행일시: examData.시행일시 || new Date().toISOString(),
      총점: examData.총점,
      등수: examData.등수,
      상위퍼센트: examData.상위퍼센트,
      응시인원: examData.응시인원,
      과목별점수: examData.과목별점수 || {},
      과목별등수: examData.과목별등수 || {},
      틀린문제: examData.틀린문제 || {},
      수강강의: examData.수강강의 || '-'
    };

    if (existingIndex >= 0) {
      studentData.exams[existingIndex] = examRecord;
      console.log(`🔄 시험 결과 업데이트: ${studentId} - ${examData.시험ID}`);
    } else {
      studentData.exams.push(examRecord);
      console.log(`✅ 새 시험 결과 추가: ${studentId} - ${examData.시험ID}`);
    }

    // 시험 날짜 순 정렬
    studentData.exams.sort((a, b) => 
      new Date(a.시행일시) - new Date(b.시행일시)
    );

    // 통계 재계산
    studentData.통계 = this.calculateStudentStats(studentData.exams);
    studentData.lastUpdated = new Date().toISOString();

    // 파일 저장
    this.fs.writeFileSync(filePath, JSON.stringify(studentData, null, 2), 'utf8');
    console.log(`💾 저장 완료: ${filePath}`);

    return true;
  } catch (error) {
    console.error('❌ 시험 결과 저장 실패:', error);
    console.error('상세 정보:', {
      studentId,
      studentName,
      examData
    });
    return false;
  }
}

  /**
   * 학생의 전체 성적 이력 로드
   * @param {string} studentId - 학생 ID
   * @returns {object|null} 학생 데이터 또는 null
   */
  loadStudentHistory(studentId) {
    if (!isElectron()) {
      console.error('❌ Electron 환경에서만 사용 가능합니다.');
      return null;
    }

    try {
      const filePath = this.path.join(this.dataPath, `${studentId}.json`);
      
      if (!this.fs.existsSync(filePath)) {
        console.log(`ℹ️ 학생 데이터 없음: ${studentId}`);
        return null;
      }

      const fileContent = this.fs.readFileSync(filePath, 'utf8');
      const studentData = JSON.parse(fileContent);
      
      console.log(`✅ 학생 데이터 로드: ${studentId} (${studentData.exams.length}회 응시)`);
      return studentData;
    } catch (error) {
      console.error('❌ 학생 데이터 로드 실패:', error);
      return null;
    }
  }

  /**
   * 전체 학생 목록 가져오기
   * @returns {Array} 학생 요약 정보 배열
   */
  getAllStudents() {
    if (!isElectron()) {
      console.error('❌ Electron 환경에서만 사용 가능합니다.');
      return [];
    }

    try {
      console.log('📂 학생 데이터 경로:', this.dataPath);
      
      if (!this.fs.existsSync(this.dataPath)) {
        console.warn('⚠️ 학생 데이터 폴더가 없습니다:', this.dataPath);
        return [];
      }
      
      const files = this.fs.readdirSync(this.dataPath);
      console.log('📄 찾은 파일 목록:', files);
      
      const students = [];

      files.forEach(filename => {
        if (filename.endsWith('.json')) {
          try {
            const filePath = this.path.join(this.dataPath, filename);
            console.log('📖 파일 읽기:', filePath);
            
            const fileContent = this.fs.readFileSync(filePath, 'utf8');
            const studentData = JSON.parse(fileContent);
            
            console.log('✅ 파싱 성공:', filename, {
              studentId: studentData.studentId,
              examsCount: studentData.exams?.length || 0,
              hasStats: !!studentData.통계
            });
            
            // 안전한 데이터 추출
            const exams = Array.isArray(studentData.exams) ? studentData.exams : [];
            const stats = studentData.통계 || {
              평균점수: 0,
              성장률: 0,
              성장패턴: '데이터부족'
            };
            
            // 요약 정보만 추출
            students.push({
              studentId: studentData.studentId,
              studentName: studentData.studentName || studentData.studentId,
              직렬: studentData.직렬 || '미지정',
              응시횟수: exams.length,
              평균점수: stats.평균점수 || 0,
              최근점수: exams.length > 0 
                ? exams[exams.length - 1].총점 
                : 0,
              최근시험일: exams.length > 0
                ? exams[exams.length - 1].시행일시
                : null,
              성장률: stats.성장률 || 0,
              성장패턴: stats.성장패턴 || '데이터부족',
              lastUpdated: studentData.lastUpdated || new Date().toISOString()
            });
          } catch (fileError) {
            console.error(`❌ 파일 처리 실패 (${filename}):`, fileError);
          }
        }
      });

      console.log(`✅ 전체 학생 목록 로드: ${students.length}명`);
      if (students.length > 0) {
        console.log('첫 번째 학생:', students[0]);
      }
      
      return students.sort((a, b) => 
        new Date(b.lastUpdated) - new Date(a.lastUpdated)
      );
    } catch (error) {
      console.error('❌ 학생 목록 로드 실패:', error);
      console.error('스택 트레이스:', error.stack);
      return [];
    }
  }

  /**
   * 특정 시험 기록 삭제
   * @param {string} studentId - 학생 ID
   * @param {string} examId - 시험 ID
   */
  deleteExam(studentId, examId) {
    if (!isElectron()) {
      console.error('❌ Electron 환경에서만 사용 가능합니다.');
      return false;
    }

    try {
      const studentData = this.loadStudentHistory(studentId);
      if (!studentData) return false;

      const initialCount = studentData.exams.length;
      studentData.exams = studentData.exams.filter(exam => exam.시험ID !== examId);

      if (studentData.exams.length === initialCount) {
        console.log(`ℹ️ 삭제할 시험 없음: ${examId}`);
        return false;
      }

      // 통계 재계산
      studentData.통계 = this.calculateStudentStats(studentData.exams);
      studentData.lastUpdated = new Date().toISOString();

      // 저장
      const filePath = this.path.join(this.dataPath, `${studentId}.json`);
      this.fs.writeFileSync(filePath, JSON.stringify(studentData, null, 2), 'utf8');
      
      console.log(`✅ 시험 기록 삭제: ${studentId} - ${examId}`);
      return true;
    } catch (error) {
      console.error('❌ 시험 기록 삭제 실패:', error);
      return false;
    }
  }

  /**
   * 학생 데이터 완전 삭제
   * @param {string} studentId - 학생 ID
   */
  deleteStudent(studentId) {
    if (!isElectron()) {
      console.error('❌ Electron 환경에서만 사용 가능합니다.');
      return false;
    }

    try {
      const filePath = this.path.join(this.dataPath, `${studentId}.json`);
      
      if (!this.fs.existsSync(filePath)) {
        console.log(`ℹ️ 삭제할 학생 데이터 없음: ${studentId}`);
        return false;
      }

      this.fs.unlinkSync(filePath);
      console.log(`✅ 학생 데이터 삭제: ${studentId}`);
      return true;
    } catch (error) {
      console.error('❌ 학생 데이터 삭제 실패:', error);
      return false;
    }
  }

  /**
   * 학생 통계 계산
   * @param {Array} exams - 시험 데이터 배열
   * @returns {object} 통계 객체
   */
  calculateStudentStats(exams) {
  // 🆕 안전 체크
  if (!exams || !Array.isArray(exams) || exams.length === 0) {
    return {
      총응시횟수: 0,
      평균점수: 0,
      최고점수: 0,
      최저점수: 0,
      성장률: 0,
      성장패턴: '데이터부족',
      강점과목: '-',
      취약과목: '-'
    };
  }

  const scores = exams.map(e => e.총점);
  const totalScore = scores.reduce((a, b) => a + b, 0);

  const stats = {
    총응시횟수: exams.length,
    평균점수: parseFloat((totalScore / exams.length).toFixed(1)),
    최고점수: Math.max(...scores),
    최저점수: Math.min(...scores),
    성장률: 0,
    성장패턴: '데이터부족',
    강점과목: '-',
    취약과목: '-'
  };

  // 성장률 계산
  if (exams.length >= 2) {
    const firstScore = scores[0];
    const lastScore = scores[scores.length - 1];
    stats.성장률 = parseFloat((((lastScore - firstScore) / firstScore) * 100).toFixed(1));
    
    // 성장패턴 분석
    stats.성장패턴 = this.analyzeGrowthPattern(exams);
    
    // 강점과목 분석
    stats.강점과목 = this.analyzeStrengthSubjects(exams);
    
    // 🆕 취약과목 분석
    stats.취약과목 = this.analyzeWeakSubjects(exams);
  }

  return stats;
}

  /**
   * 성장패턴 분석
   */
  analyzeGrowthPattern(exams) {
    if (!exams || exams.length < 2) return '데이터부족';
    
    const scores = exams.map(e => e.총점);
    const firstScore = scores[0];
    const lastScore = scores[scores.length - 1];
    const improvement = lastScore - firstScore;
    
    // 전반부 vs 후반부 성장률
    const midPoint = Math.floor(exams.length / 2);
    const firstHalf = exams.slice(0, midPoint);
    const secondHalf = exams.slice(midPoint);
    
    const avgFirst = firstHalf.reduce((sum, e) => sum + e.총점, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((sum, e) => sum + e.총점, 0) / secondHalf.length;
    const lateGrowth = avgSecond - avgFirst;
    
    // 중간 최고점 체크
    const maxScore = Math.max(...scores);
    const maxIndex = scores.indexOf(maxScore);
    const isMiddlePeak = maxIndex > 0 && maxIndex < scores.length - 1;
    
    // 패턴 분류 (최종 점수 기준으로 판단)
    // 1. 급경사형: 큰 성장
    if (improvement > 50 && lateGrowth > 30) return '급경사형 🚀';
    
    // 2. 역U자형: 하락
    if (improvement < -30) return '역U자형 📉';
    if (isMiddlePeak && lastScore < maxScore - 20) return '역U자형 📉';
    
    // 3. 완만형: 중간 이상 점수대(50점+)에서 10-50점 성장
    if (improvement >= 10 && improvement <= 50 && lastScore >= 50) return '완만형 📈';
    
    // 4. 안정고득점형: 고득점(70점+)을 안정적으로 유지 (변동 10점 이내)
    if (Math.abs(improvement) < 10 && lastScore >= 70) return '안정고득점형 ━';
    
    // 5. U자형: 초반 부진 후 회복
    if (firstScore > lastScore && avgSecond > avgFirst) return 'U자형 🔄';
    
    // 6. 정체형: 최종 점수가 50점 미만 (성장이 있어도 여전히 낮은 점수대)
    if (lastScore < 50) return '정체형 ⏸️';
    
    return '완만형 📈';
  }

  /**
   * 강점과목 분석
   */
  analyzeStrengthSubjects(exams) {
    if (!exams || exams.length < 2) return '-';
    
    const firstExam = exams[0];
    const lastExam = exams[exams.length - 1];
    
    if (!firstExam.과목별점수 || !lastExam.과목별점수) return '-';
    
    const subjects = Object.keys(firstExam.과목별점수);
    const growthData = subjects.map(subject => {
      const initial = firstExam.과목별점수[subject] || 0;
      const final = lastExam.과목별점수[subject] || 0;
      const growth = final - initial;
      
      return { subject, growth, initial, final };
    }).filter(d => d.growth > 0)
      .sort((a, b) => b.growth - a.growth);
    
    if (growthData.length === 0) return '-';
    
    const top2 = growthData.slice(0, 2);
    // 🆕 상세 설명 추가: "과목명(첫 시험 대비 +XX점 향상)"
    return top2.map(d => `${d.subject}(첫 시험 대비 +${d.growth.toFixed(1)}점 향상)`).join(', ');
  }

  /**
   * 취약과목 분석
   */
  analyzeWeakSubjects(exams) {
    if (!exams || exams.length < 2) return '-';
    
    const firstExam = exams[0];
    const lastExam = exams[exams.length - 1];
    
    if (!firstExam.과목별점수 || !lastExam.과목별점수) return '-';
    
    const subjects = Object.keys(firstExam.과목별점수);
    const growthData = subjects.map(subject => {
      const initial = firstExam.과목별점수[subject] || 0;
      const final = lastExam.과목별점수[subject] || 0;
      const growth = final - initial;
      
      return { subject, growth, final, initial };
    }).sort((a, b) => a.growth - b.growth); // 성장률 낮은 순
    
    // 성장률이 낮거나 최종 점수가 낮은 과목
    const weak = growthData.filter(d => d.growth < 5 || d.final < 60);
    
    if (weak.length === 0) return '-';
    
    const top2 = weak.slice(0, 2);
    // 🆕 상세 설명 추가
    return top2.map(d => {
      if (d.growth < 0) {
        // 하락한 경우
        return `${d.subject}(첫 시험 대비 ${d.growth.toFixed(1)}점 하락)`;
      } else if (d.final < 60) {
        // 최종 점수가 낮은 경우
        return `${d.subject}(최종 ${d.final.toFixed(1)}점으로 평균 이하)`;
      } else {
        // 성장이 미미한 경우
        return `${d.subject}(첫 시험 대비 +${d.growth.toFixed(1)}점, 성장 미미)`;
      }
    }).join(', ');
  }

  /**
   * 전체 데이터 Excel 내보내기
   * @returns {Array} CSV 형식 데이터
   */
  exportAllData() {
    const students = this.getAllStudents();
    const exportData = [];

    students.forEach(student => {
      const fullData = this.loadStudentHistory(student.studentId);
      if (!fullData) return;

      fullData.exams.forEach(exam => {
        const row = {
          학생ID: fullData.studentId,
          이름: fullData.studentName,
          직렬: fullData.직렬,
          시험ID: exam.시험ID,
          시험명: exam.시험명,
          시행일시: exam.시행일시,
          총점: exam.총점,
          등수: exam.등수,
          상위퍼센트: exam.상위퍼센트,
          응시인원: exam.응시인원,
          수강강의: exam.수강강의
        };

        // 과목별 점수 추가
        if (exam.과목별점수) {
          Object.keys(exam.과목별점수).forEach(subject => {
            row[`${subject}_점수`] = exam.과목별점수[subject];
          });
        }

        exportData.push(row);
      });
    });

    console.log(`✅ 전체 데이터 내보내기: ${exportData.length}건`);
    return exportData;
  }
}

// 싱글톤 인스턴스
const progressManager = new StudentProgressManager();

export default progressManager;