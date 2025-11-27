import React, { useState, useEffect } from 'react';
import { Upload, Users, AlertCircle, CheckCircle, FileText, Trash2, RotateCcw, CheckSquare, Square } from 'lucide-react';

// Electron 환경 체크
const isElectron = () => {
  return window && window.process && window.process.type;
};

function OMRSettings() {
  const [studentRegistry, setStudentRegistry] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [showAllStudents, setShowAllStudents] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState(new Set());
  const [backupList, setBackupList] = useState([]);
  const [showBackups, setShowBackups] = useState(false);

  // 컴포넌트 마운트 시 기존 student_registry.json 로드
  useEffect(() => {
    loadStudentRegistry();
    loadBackupList();
  }, []);

  const loadStudentRegistry = () => {
    try {
      if (isElectron()) {
        const fs = window.require('fs');
        const path = window.require('path');
        const { app } = window.require('@electron/remote');
        
        const dataPath = path.join(app.getPath('userData'), 'data');
        const registryPath = path.join(dataPath, 'student_registry.json');

        if (fs.existsSync(registryPath)) {
          const data = fs.readFileSync(registryPath, 'utf8');
          const registry = JSON.parse(data);
          setStudentRegistry(registry);
          console.log('✅ [Electron] student_registry.json 로드 완료:', registry.totalCount, '명');
        } else {
          console.log('ℹ️ [Electron] student_registry.json 없음 - 신규 업로드 필요');
        }
      } else {
        const data = localStorage.getItem('student_registry');
        if (data) {
          const registry = JSON.parse(data);
          setStudentRegistry(registry);
          console.log('✅ [Browser] student_registry.json 로드 완료:', registry.totalCount, '명');
        } else {
          console.log('ℹ️ [Browser] student_registry.json 없음 - 신규 업로드 필요');
        }
      }
    } catch (error) {
      console.error('❌ student_registry.json 로드 실패:', error);
    }
  };

  const loadBackupList = () => {
    try {
      if (isElectron()) {
        const fs = window.require('fs');
        const path = window.require('path');
        const { app } = window.require('@electron/remote');
        
        const dataPath = path.join(app.getPath('userData'), 'data', 'backups');
        
        if (fs.existsSync(dataPath)) {
          const files = fs.readdirSync(dataPath)
            .filter(f => f.startsWith('student_registry_backup_') && f.endsWith('.json'))
            .map(f => {
              const filePath = path.join(dataPath, f);
              const stats = fs.statSync(filePath);
              return {
                filename: f,
                path: filePath,
                date: stats.mtime,
                size: stats.size
              };
            })
            .sort((a, b) => b.date - a.date);
          
          setBackupList(files);
        }
      }
    } catch (error) {
      console.error('❌ 백업 목록 로드 실패:', error);
    }
  };

  const createBackup = () => {
    try {
      if (!studentRegistry || !isElectron()) return;
      
      const fs = window.require('fs');
      const path = window.require('path');
      const { app } = window.require('@electron/remote');
      
      const backupPath = path.join(app.getPath('userData'), 'data', 'backups');
      
      // backups 폴더 생성
      if (!fs.existsSync(backupPath)) {
        fs.mkdirSync(backupPath, { recursive: true });
      }
      
      // 백업 파일명 생성 (타임스탬프)
      const now = new Date();
      const timestamp = now.toISOString().replace(/[:.]/g, '-').split('T').join('_').split('.')[0];
      const backupFilename = `student_registry_backup_${timestamp}.json`;
      const backupFilePath = path.join(backupPath, backupFilename);
      
      // 백업 저장
      fs.writeFileSync(backupFilePath, JSON.stringify(studentRegistry, null, 2), 'utf8');
      console.log('✅ 백업 생성:', backupFilename);
      
      // 오래된 백업 삭제 (최근 10개만 유지)
      const files = fs.readdirSync(backupPath)
        .filter(f => f.startsWith('student_registry_backup_'))
        .map(f => ({
          name: f,
          path: path.join(backupPath, f),
          time: fs.statSync(path.join(backupPath, f)).mtime.getTime()
        }))
        .sort((a, b) => b.time - a.time);
      
      if (files.length > 10) {
        files.slice(10).forEach(f => {
          fs.unlinkSync(f.path);
          console.log('🗑️ 오래된 백업 삭제:', f.name);
        });
      }
      
      loadBackupList();
    } catch (error) {
      console.error('❌ 백업 생성 실패:', error);
    }
  };

  const restoreFromBackup = (backupPath) => {
    try {
      if (!isElectron()) return;
      
      const fs = window.require('fs');
      const path = window.require('path');
      const { app } = window.require('@electron/remote');
      
      // 현재 데이터 백업 (복구 전)
      createBackup();
      
      // 백업 파일 읽기
      const data = fs.readFileSync(backupPath, 'utf8');
      const registry = JSON.parse(data);
      
      // 복구
      saveStudentRegistry(registry);
      setStudentRegistry(registry);
      setUploadStatus(`✅ 백업 복구 완료: ${registry.totalCount}명`);
      
      setTimeout(() => setUploadStatus(''), 3000);
    } catch (error) {
      setUploadError(`❌ 백업 복구 실패: ${error.message}`);
      console.error('백업 복구 오류:', error);
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setUploadStatus('업로드 중...');
    setUploadError('');

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        // 기존 데이터 백업
        if (studentRegistry) {
          createBackup();
        }
        
        // ✅ ArrayBuffer로 읽어서 인코딩 자동 감지
        const buffer = e.target.result;
        let csvText = '';
        
        // UTF-8 먼저 시도 (BOM 제거)
        try {
          const decoder = new TextDecoder('utf-8');
          csvText = decoder.decode(buffer);
          // BOM 제거
          if (csvText.charCodeAt(0) === 0xFEFF) {
            csvText = csvText.slice(1);
          }
          console.log('✅ UTF-8 인코딩으로 읽기 성공');
        } catch (err) {
          // UTF-8 실패 시 EUC-KR 시도
          try {
            const decoder = new TextDecoder('euc-kr');
            csvText = decoder.decode(buffer);
            console.log('✅ EUC-KR 인코딩으로 읽기 성공');
          } catch (err2) {
            throw new Error('지원하지 않는 인코딩입니다');
          }
        }
        
        const registry = parseStudentCSV(csvText);
        saveStudentRegistry(registry);
        setStudentRegistry(registry);
        setUploadStatus(`✅ 업로드 완료: ${registry.totalCount}명 등록됨`);
        
        setTimeout(() => setUploadStatus(''), 3000);
      } catch (error) {
        setUploadError(`❌ 업로드 실패: ${error.message}`);
        console.error('CSV 파싱 오류:', error);
      }
    };

    reader.onerror = () => {
      setUploadError('❌ 파일 읽기 실패');
    };

    // ✅ ArrayBuffer로 읽기 (인코딩 감지를 위해)
    reader.readAsArrayBuffer(file);
    event.target.value = '';
  };

  const parseStudentCSV = (csvText) => {
    const lines = csvText.trim().split('\n');
    
    if (lines.length === 0) {
      throw new Error('CSV 파일이 비어있습니다');
    }

    const students = [];
    const errors = [];

    lines.forEach((line, index) => {
      const trimmedLine = line.trim();
      if (!trimmedLine) return;

      const parts = trimmedLine.split(',');
      
      if (parts.length !== 3) {
        errors.push(`${index + 1}번째 줄: 형식 오류 (3개 컬럼 필요)`);
        return;
      }

      let [name, phone, birthDate] = parts.map(p => p.trim());

      // 유효성 검사
      if (!name) {
        errors.push(`${index + 1}번째 줄: 이름 없음`);
        return;
      }
      
      // ✅ 핸드폰번호: 8자리만 허용 (010 제외)
      if (!/^\d{8}$/.test(phone)) {
        errors.push(`${index + 1}번째 줄: 연락처 형식 오류 (8자리 숫자 필요, 010 제외) - "${phone}"`);
        return;
      }
      
      // ✅ 생년월일: 1-6자리 숫자 허용 → 6자리로 자동 패딩
      if (!/^\d{1,6}$/.test(birthDate)) {
        errors.push(`${index + 1}번째 줄: 생년월일 형식 오류 (1-6자리 숫자) - "${birthDate}"`);
        return;
      }
      
      // ✅ 생년월일 앞에 0 채우기 (906 → 000906)
      birthDate = birthDate.padStart(6, '0');
      
      console.log(`✅ 학생 등록: ${name} / 생년월일: ${birthDate} / 연락처: ${phone}`);

      const studentId = `${birthDate}_${phone}`;

      // 중복 체크
      if (students.some(s => s.studentId === studentId)) {
        errors.push(`${index + 1}번째 줄: 중복된 학생 (${name})`);
        return;
      }

      students.push({
        studentId,
        name,
        phone,
        birthDate,
        registeredDate: new Date().toISOString()
      });
    });

    if (errors.length > 0) {
      throw new Error(`CSV 파싱 오류:\n${errors.slice(0, 5).join('\n')}${errors.length > 5 ? `\n...외 ${errors.length - 5}개` : ''}`);
    }

    if (students.length === 0) {
      throw new Error('유효한 학생 데이터가 없습니다');
    }

    return {
      students,
      totalCount: students.length,
      lastUpdated: new Date().toISOString()
    };
  };

  const saveStudentRegistry = (registry) => {
    try {
      if (isElectron()) {
        const fs = window.require('fs');
        const path = window.require('path');
        const { app } = window.require('@electron/remote');
        
        const dataPath = path.join(app.getPath('userData'), 'data');
        
        if (!fs.existsSync(dataPath)) {
          fs.mkdirSync(dataPath, { recursive: true });
        }

        const registryPath = path.join(dataPath, 'student_registry.json');
        fs.writeFileSync(registryPath, JSON.stringify(registry, null, 2), 'utf8');
        
        console.log('✅ [Electron] student_registry.json 저장 완료:', registryPath);
      } else {
        localStorage.setItem('student_registry', JSON.stringify(registry));
        console.log('✅ [Browser] student_registry.json 저장 완료 (localStorage)');
      }
    } catch (error) {
      console.error('❌ student_registry.json 저장 실패:', error);
      throw error;
    }
  };

  const handleSelectAll = () => {
    if (selectedStudents.size === studentRegistry.students.length) {
      setSelectedStudents(new Set());
    } else {
      setSelectedStudents(new Set(studentRegistry.students.map(s => s.studentId)));
    }
  };

  const handleSelectStudent = (studentId) => {
    const newSelected = new Set(selectedStudents);
    if (newSelected.has(studentId)) {
      newSelected.delete(studentId);
    } else {
      newSelected.add(studentId);
    }
    setSelectedStudents(newSelected);
  };

  const handleDeleteSelected = () => {
    if (selectedStudents.size === 0) {
      window.alert('삭제할 학생을 선택하세요.');
      return;
    }

    if (!window.confirm(`선택한 ${selectedStudents.size}명의 학생을 삭제하시겠습니까?`)) {
      return;
    }

    // 백업 생성
    createBackup();

    // 선택된 학생 제외
    const newStudents = studentRegistry.students.filter(s => !selectedStudents.has(s.studentId));
    
    const newRegistry = {
      students: newStudents,
      totalCount: newStudents.length,
      lastUpdated: new Date().toISOString()
    };

    saveStudentRegistry(newRegistry);
    setStudentRegistry(newRegistry);
    setSelectedStudents(new Set());
    setUploadStatus(`✅ ${selectedStudents.size}명 삭제 완료`);
    
    setTimeout(() => setUploadStatus(''), 3000);
  };

  const handleDeleteAll = () => {
    if (!window.confirm('⚠️ 모든 수강생 데이터를 삭제하시겠습니까?\n\n삭제 전 자동 백업이 생성됩니다.')) {
      return;
    }

    if (!window.confirm('정말로 모든 데이터를 삭제하시겠습니까? 이 작업은 되돌릴 수 있지만 백업에서 복구해야 합니다.')) {
      return;
    }

    // 백업 생성
    createBackup();

    const emptyRegistry = {
      students: [],
      totalCount: 0,
      lastUpdated: new Date().toISOString()
    };

    saveStudentRegistry(emptyRegistry);
    setStudentRegistry(emptyRegistry);
    setSelectedStudents(new Set());
    setUploadStatus('✅ 모든 데이터 삭제 완료 (백업 저장됨)');
    
    setTimeout(() => setUploadStatus(''), 3000);
  };

  return (
    <div className="p-6">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">⚙️ 설정</h1>

        {/* CSV 업로드 섹션 */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Upload size={20} />
            수강생 명단 업로드
          </h2>
          
          <div className="mb-4">
            <div className="bg-blue-50 border border-blue-200 rounded p-4 mb-4">
              <p className="text-sm text-blue-800 font-medium mb-2">📋 CSV 파일 형식:</p>
              <div className="font-mono text-xs bg-white p-3 rounded border">
                <div className="text-gray-600 mb-1">이름,핸드폰번호(8자리),생년월일(6자리)</div>
                <div>김철수,12345678,950101</div>
                <div>이영희,87654321,000906</div>
              </div>
              <ul className="text-xs text-blue-700 mt-3 space-y-1">
                <li>• 핸드폰번호: 010 제외, 하이픈 없이 8자리 (예: 12345678)</li>
                <li>• 생년월일: 6자리 (예: 950101, 000906)</li>
                <li>• 엑셀에서 906으로 표시되어도 자동으로 000906으로 처리됩니다</li>
              </ul>
            </div>

            <label className="flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer font-medium">
              <Upload size={18} />
              CSV 파일 선택
              <input 
                type="file" 
                accept=".csv" 
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {uploadStatus && (
            <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded flex items-center gap-2">
              <CheckCircle size={18} className="text-green-600" />
              <span className="text-sm text-green-800">{uploadStatus}</span>
            </div>
          )}

          {uploadError && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded flex items-center gap-2">
              <AlertCircle size={18} className="text-red-600" />
              <span className="text-sm text-red-800 whitespace-pre-line">{uploadError}</span>
            </div>
          )}
        </div>

        {/* 등록된 수강생 목록 */}
        {studentRegistry && studentRegistry.totalCount > 0 && (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Users size={20} />
                등록된 수강생 목록
                <span className="text-blue-600">({studentRegistry.totalCount}명)</span>
              </h2>
              
              <div className="flex gap-2">
                <button
                  onClick={() => setShowBackups(!showBackups)}
                  className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-1"
                >
                  <RotateCcw size={14} />
                  백업 관리
                </button>
                <button
                  onClick={() => setShowAllStudents(!showAllStudents)}
                  className="px-3 py-1.5 text-sm bg-gray-100 rounded hover:bg-gray-200"
                >
                  {showAllStudents ? '접기' : '전체 보기'}
                </button>
              </div>
            </div>

            {/* 백업 관리 패널 */}
            {showBackups && (
              <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded">
                <h3 className="font-bold text-sm mb-2">📦 백업 목록 (최근 10개)</h3>
                {backupList.length === 0 ? (
                  <p className="text-xs text-gray-600">백업 파일이 없습니다.</p>
                ) : (
                  <div className="space-y-2">
                    {backupList.map(backup => (
                      <div key={backup.filename} className="flex items-center justify-between bg-white p-2 rounded border">
                        <div className="text-xs">
                          <div className="font-medium">{backup.filename}</div>
                          <div className="text-gray-500">{new Date(backup.date).toLocaleString('ko-KR')}</div>
                        </div>
                        <button
                          onClick={() => restoreFromBackup(backup.path)}
                          className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
                        >
                          복구
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 삭제 버튼들 */}
            <div className="flex gap-2 mb-4">
              <button
                onClick={handleSelectAll}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-1"
              >
                {selectedStudents.size === studentRegistry.students.length ? (
                  <><CheckSquare size={14} /> 전체 해제</>
                ) : (
                  <><Square size={14} /> 전체 선택</>
                )}
              </button>
              
              <button
                onClick={handleDeleteSelected}
                disabled={selectedStudents.size === 0}
                className="px-3 py-1.5 text-sm bg-orange-600 text-white rounded hover:bg-orange-700 disabled:bg-gray-300 flex items-center gap-1"
              >
                <Trash2 size={14} />
                선택 삭제 ({selectedStudents.size})
              </button>
              
              <button
                onClick={handleDeleteAll}
                className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700 flex items-center gap-1"
              >
                <Trash2 size={14} />
                전체 삭제
              </button>
            </div>

            <div className="text-xs text-gray-500 mb-3">
              마지막 업데이트: {new Date(studentRegistry.lastUpdated).toLocaleString('ko-KR')}
            </div>

            <div className="border rounded overflow-hidden">
              <div className={`overflow-y-auto ${showAllStudents ? 'max-h-96' : 'max-h-48'}`}>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-4 py-2 text-left w-12">
                        <input
                          type="checkbox"
                          checked={selectedStudents.size === studentRegistry.students.length}
                          onChange={handleSelectAll}
                          className="cursor-pointer"
                        />
                      </th>
                      <th className="px-4 py-2 text-left">번호</th>
                      <th className="px-4 py-2 text-left">이름</th>
                      <th className="px-4 py-2 text-left">연락처</th>
                      <th className="px-4 py-2 text-left">생년월일</th>
                      <th className="px-4 py-2 text-left">학생 ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentRegistry.students.map((student, index) => (
                      <tr 
                        key={student.studentId} 
                        className={`border-t hover:bg-gray-50 ${selectedStudents.has(student.studentId) ? 'bg-blue-50' : ''}`}
                      >
                        <td className="px-4 py-2">
                          <input
                            type="checkbox"
                            checked={selectedStudents.has(student.studentId)}
                            onChange={() => handleSelectStudent(student.studentId)}
                            className="cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-2">{index + 1}</td>
                        <td className="px-4 py-2 font-medium">{student.name}</td>
                        <td className="px-4 py-2 font-mono text-xs">{student.phone}</td>
                        <td className="px-4 py-2 font-mono text-xs">{student.birthDate}</td>
                        <td className="px-4 py-2 font-mono text-xs text-gray-500">{student.studentId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 등록된 수강생이 없을 때 */}
        {(!studentRegistry || studentRegistry.totalCount === 0) && (
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <FileText size={48} className="mx-auto mb-4 text-gray-400" />
            <p className="text-gray-600 mb-2">등록된 수강생이 없습니다</p>
            <p className="text-sm text-gray-500">CSV 파일을 업로드하여 수강생을 등록하세요</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default OMRSettings;