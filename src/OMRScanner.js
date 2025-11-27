import React, { useState, useRef, useEffect } from 'react';
import { Download, Upload, Play, Save, FolderOpen, Plus, Trash2, Copy, ChevronDown, GripVertical, FileImage, Archive } from 'lucide-react';

export default function OMRScanner({ onScanComplete, isConfirmed, onDataModified }) {
  const [images, setImages] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [threshold, setThreshold] = useState(20);
  const [status, setStatus] = useState('이미지를 업로드하세요');
  const [activityLogs, setActivityLogs] = useState([]);
  
  const [regions, setRegions] = useState([
    {
      id: 1,
      name: "영역1",
      type: "horizontal",
      firstBoxX: 100,
      firstBoxY: 200,
      boxWidth: 18,
      boxHeight: 18,
      horizontalGap: 22,
      verticalGap: 20.5,
      choiceStartValue: "1",
      choiceEndValue: "4",
      questionCount: 25,
      columns: 1,
      digitsCount: 8,
      threshold: 20,
      isStudentId: false,
      isBirthDate: false,
      isSubject: false,        // ← 추가
      isSubjectCode: false,    // ← 추가
      subjectName: ""          // ← 추가
    }
  ]);
  
  const [imageIndividualSettings, setImageIndividualSettings] = useState([]);
  const [individualRegions, setIndividualRegions] = useState([]);
  const [previewBoxes, setPreviewBoxes] = useState([]);
  const [imageBoxes, setImageBoxes] = useState([]);
  const [allResults, setAllResults] = useState([]);
  const [showPreview, setShowPreview] = useState(false);
  const [isSelectingFirstBox, setIsSelectingFirstBox] = useState(false);
  const [selectingForRegionId, setSelectingForRegionId] = useState(null);
  const [selectStart, setSelectStart] = useState(null);
  const [currentRect, setCurrentRect] = useState(null);
  const [magnifierPos, setMagnifierPos] = useState(null);
  const [selectedRegionId, setSelectedRegionId] = useState(1);
  const [showRegionDropdown, setShowRegionDropdown] = useState(false);
  const [isMovingRegion, setIsMovingRegion] = useState(false);
  const [movingRegionId, setMovingRegionId] = useState(null);
  const [moveStart, setMoveStart] = useState(null);
  const [currentMoveOffset, setCurrentMoveOffset] = useState({ x: 0, y: 0 });
  const [draggedRegionIndex, setDraggedRegionIndex] = useState(null);
  const [examInfo, setExamInfo] = useState({
  examName: '',
  examType: '',
  examDate: '',  // 🆕 시험일시 추가
  examSubjects: [''],
  subjectCodeMapping: {},  // { "A1": "행정학", "A2": "경제학" }
  subjectCodes: {}         // { "선택과목1": "행정학", "선택과목2": "경제학" }
});
  const [selectedImages, setSelectedImages] = useState([]);
  
  // 🆕 결과확정 알림 시스템
  const [lastConfirmedResultCount, setLastConfirmedResultCount] = useState(0);
// 과목코드 추가
const addSubjectCode = () => {
  const newCode = `A${Object.keys(examInfo.subjectCodeMapping).length + 1}`;
  setExamInfo({
    ...examInfo,
    subjectCodeMapping: {
      ...examInfo.subjectCodeMapping,
      [newCode]: ''
    }
  });
};

// 과목코드 삭제
const deleteSubjectCode = (code) => {
  const newMapping = { ...examInfo.subjectCodeMapping };
  delete newMapping[code];
  
  setExamInfo({
    ...examInfo,
    subjectCodeMapping: newMapping
  });
};

// 과목코드 매핑 업데이트
const updateSubjectCodeMapping = (code, oldCode, value) => {
  const newMapping = { ...examInfo.subjectCodeMapping };
  
  if (code !== oldCode) {
    delete newMapping[oldCode];
  }
  newMapping[code] = value;
  
  setExamInfo({
    ...examInfo,
    subjectCodeMapping: newMapping
  });
};

  const canvasRef = useRef(null);
  const logContainerRef = useRef(null);

  const addLog = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString('ko-KR');
    const newLog = { timestamp, message, type };
    setActivityLogs(prev => [newLog, ...prev].slice(0, 100)); // 최대 100개 유지
  };

  const getCurrentDateTime = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hour = String(now.getHours()).padStart(2, '0');
    const minute = String(now.getMinutes()).padStart(2, '0');
    const second = String(now.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}${hour}${minute}${second}`;
  };

  const getCurrentDate = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  };

  const getExamPrefix = () => {
    const parts = [];
    if (examInfo.examName) parts.push(examInfo.examName);
    if (examInfo.examType) parts.push(examInfo.examType);
    if (examInfo.examSubjects.filter(s => s).length > 0) {
      parts.push(examInfo.examSubjects.filter(s => s).join('_'));
    }
    return parts.length > 0 ? parts.join('_') + '_' : '';
  };

  const getSessionFolderName = () => {
    const parts = [];
    if (examInfo.examName) parts.push(examInfo.examName);
    if (examInfo.examType) parts.push(examInfo.examType);
    if (examInfo.examSubjects.filter(s => s).length > 0) {
      parts.push(examInfo.examSubjects.filter(s => s).join('_'));
    }
    parts.push(getCurrentDate());
    return parts.join('_');
  };

  const getStudentInfo = (result) => {
    if (!result || !result.answers) return { studentId: '', birthDate: '' };
    
    let studentIdParts = []; // 수험번호 부분들을 저장할 배열
    let birthDateParts = []; // 생년월일 부분들을 저장할 배열
    
    // 수험번호 영역들을 이름 순으로 정렬하여 처리
    const sortedRegions = [...regions].sort((a, b) => {
      // "수험번호1", "수험번호2" 순서로 정렬
      return a.name.localeCompare(b.name);
    });
    
    sortedRegions.forEach(region => {
      if (region.isStudentId) {
        const values = [];
        if (region.type === "vertical") {
          for (let i = 1; i <= region.digitsCount; i++) {
            const label = `${region.name}-${i}`;
            values.push(result.answers[label] || '');
          }
          studentIdParts.push(values.join(''));
        }
      }
      
      if (region.isBirthDate) {
        const values = [];
        if (region.type === "vertical") {
          for (let i = 1; i <= region.digitsCount; i++) {
            const label = `${region.name}-${i}`;
            values.push(result.answers[label] || '');
          }
          birthDateParts.push(values.join(''));
        }
      }
    });
    
    // 모든 부분을 합쳐서 최종 수험번호와 생년월일 생성
    const studentId = studentIdParts.join('');
    const birthDate = birthDateParts.join('');
    
    console.log('수험번호 처리:', {
      studentIdParts,
      finalStudentId: studentId,
      birthDateParts,
      finalBirthDate: birthDate
    });
    
    return { studentId, birthDate };
  };

  const isCurrentImageIndividual = () => {
    return imageIndividualSettings[currentImageIndex] === true;
  };

  const toggleCurrentImageIndividual = () => {
    if (!imageIndividualSettings[currentImageIndex]) {
      const confirmed = window.confirm('모든 영역을 체크하고나서 개별 설정을 해야 합니다.\n진행하시겠습니까?');
      if (!confirmed) {
        addLog('개별 설정 취소됨', 'warning');
        return;
      }
    }
    
    const newSettings = [...imageIndividualSettings];
    newSettings[currentImageIndex] = !newSettings[currentImageIndex];
    setImageIndividualSettings(newSettings);
    
    if (newSettings[currentImageIndex] && !individualRegions[currentImageIndex]) {
      const newIndividualRegions = [...individualRegions];
      newIndividualRegions[currentImageIndex] = JSON.parse(JSON.stringify(regions));
      setIndividualRegions(newIndividualRegions);
      addLog(`이미지 ${currentImageIndex + 1} 개별 설정 활성화`, 'success');
    } else if (!newSettings[currentImageIndex]) {
      addLog(`이미지 ${currentImageIndex + 1} 개별 설정 비활성화`, 'info');
    }
  };

  const getCurrentRegions = () => {
    if (isCurrentImageIndividual() && individualRegions[currentImageIndex]) {
      return individualRegions[currentImageIndex];
    }
    return regions;
  };

const hasManualEdits = (imageIndex) => {
  const boxes = imageBoxes[imageIndex] || [];
  return boxes.some(box => box.manuallyEdited);
};

  const updateCurrentRegions = (newRegions) => {
    if (isCurrentImageIndividual()) {
      const newIndividualRegions = [...individualRegions];
      newIndividualRegions[currentImageIndex] = newRegions;
      setIndividualRegions(newIndividualRegions);
    } else {
      setRegions(newRegions);
    }
  };

  const generateChoices = (start, end) => {
    const choices = [];
    const isNumber = !isNaN(start) && !isNaN(end);
    
    if (isNumber) {
      const startNum = parseInt(start);
      const endNum = parseInt(end);
      for (let i = startNum; i <= endNum; i++) {
        choices.push(i.toString());
      }
    } else {
      const startChar = start.toUpperCase().charCodeAt(0);
      const endChar = end.toUpperCase().charCodeAt(0);
      for (let i = startChar; i <= endChar; i++) {
        choices.push(String.fromCharCode(i));
      }
    }
    return choices;
  };

  const generateAllBoxes = (regionsToUse) => {
    const boxes = [];

    regionsToUse.forEach((region) => {
      if (region.type === "horizontal") {
        const choices = generateChoices(region.choiceStartValue, region.choiceEndValue);
        
        for (let col = 0; col < region.columns; col++) {
          for (let q = 0; q < region.questionCount; q++) {
            const questionNum = col * region.questionCount + q + 1;
            
            for (let choiceIdx = 0; choiceIdx < choices.length; choiceIdx++) {
              boxes.push({
                regionId: region.id,
                regionName: region.name,
                displayLabel: `${region.name}-${questionNum}`,
                questionNumber: questionNum,
                choice: choices[choiceIdx],
                x: region.firstBoxX + choiceIdx * (region.boxWidth + region.horizontalGap),
                y: region.firstBoxY + q * (region.boxHeight + region.verticalGap),
                width: region.boxWidth,
                height: region.boxHeight,
                checked: false
              });
            }
          }
        }
      } else {
        const choices = generateChoices(region.choiceStartValue, region.choiceEndValue);
        
        for (let digit = 0; digit < region.digitsCount; digit++) {
          for (let choiceIdx = 0; choiceIdx < choices.length; choiceIdx++) {
            boxes.push({
              regionId: region.id,
              regionName: region.name,
              displayLabel: `${region.name}-${digit + 1}`,
              digitIndex: digit + 1,
              choice: choices[choiceIdx],
              x: region.firstBoxX + digit * (region.boxWidth + region.horizontalGap),
              y: region.firstBoxY + choiceIdx * (region.boxHeight + region.verticalGap),
              width: region.boxWidth,
              height: region.boxHeight,
              checked: false
            });
          }
        }
      }
    });

    return boxes;
  };

  const updateAllNonIndividualImageBoxes = (newRegions) => {
    if (images.length === 0) return;
    
    const newImageBoxes = [...imageBoxes];
    const newAllResults = [...allResults];
    
    for (let i = 0; i < images.length; i++) {
      if (!imageIndividualSettings[i]) {
        const oldBoxes = imageBoxes[i] || [];
        const newBoxes = generateAllBoxes(newRegions);
        
        if (oldBoxes.length > 0) {
          newBoxes.forEach(newBox => {
            const oldBox = oldBoxes.find(ob => 
              ob.displayLabel === newBox.displayLabel && 
              ob.choice === newBox.choice
            );
            if (oldBox) {
              newBox.checked = oldBox.checked;
            }
          });
        }
        
        newImageBoxes[i] = newBoxes;
        
        if (allResults[i]) {
          const answers = {};
          const uniqueLabels = [...new Set(newBoxes.map(b => b.displayLabel))];
          
          uniqueLabels.forEach(label => {
            answers[label] = "";
          });
          
          newBoxes.forEach(box => {
            if (box.checked) {
              const currentAnswer = answers[box.displayLabel];
              if (currentAnswer === "") {
                answers[box.displayLabel] = box.choice.toString();
              } else {
                answers[box.displayLabel] = currentAnswer + "/" + box.choice;
              }
            }
          });
          
          newAllResults[i] = {
            ...newAllResults[i],
            answers: answers
          };
        }
      }
    }
    
    setImageBoxes(newImageBoxes);
    setAllResults(newAllResults);
  };

  useEffect(() => {
    if (images.length > 0 && !isCurrentImageIndividual()) {
      updateAllNonIndividualImageBoxes(regions);
    }
  }, [regions]);

  useEffect(() => {
    if (showPreview) {
      const currentRegionSet = getCurrentRegions();
      setPreviewBoxes(generateAllBoxes(currentRegionSet));
    }
  }, [showPreview, regions, currentImageIndex, imageIndividualSettings, individualRegions]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (showRegionDropdown && !e.target.closest('.region-dropdown-container')) {
        setShowRegionDropdown(false);
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showRegionDropdown]);

  useEffect(() => {
    if (images.length > 0 && images[currentImageIndex]) {
      drawCanvas();
    } else if (showPreview && previewBoxes.length > 0) {
      drawCanvas();
    }
  }, [currentImageIndex, images, previewBoxes, imageBoxes, currentRect, allResults, isMovingRegion, currentMoveOffset, showPreview]);

  const getErrorLabels = (imageIndex) => {
    const result = allResults[imageIndex];
    if (!result || !result.answers) return [];
    
    const errorLabels = [];
    Object.entries(result.answers).forEach(([label, value]) => {
      if (value.includes('/') || value === '') {
        errorLabels.push(label);
      }
    });
    
    return errorLabels;
  };

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    if (images.length === 0) {
      canvas.width = 900;
      canvas.height = 600;
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      if (showPreview && previewBoxes.length > 0) {
        const scale = 0.5;
        const drawnRegions = new Set();
        
        previewBoxes.forEach((box) => {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.strokeRect(
            box.x * scale, 
            box.y * scale, 
            box.width * scale, 
            box.height * scale
          );
          
          if (!drawnRegions.has(box.regionId)) {
            drawnRegions.add(box.regionId);
            ctx.fillStyle = '#3b82f6';
            ctx.font = 'bold 12px sans-serif';
            const chars = box.regionName.split('');
            chars.forEach((char, idx) => {
              ctx.fillText(char, (box.x - 15) * scale, (box.y + 15 + idx * 14) * scale);
            });
          }
        });
      }
      return;
    }

    const currentImage = images[currentImageIndex];
    if (!currentImage || !currentImage.img) return;

    const img = currentImage.img;

    canvas.width = 900;
    canvas.height = (img.height / img.width) * 900;
    const scale = canvas.width / img.width;

    ctx.filter = `brightness(${currentImage.brightness}%) contrast(${currentImage.contrast}%)`;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.filter = 'none';

    if (currentRect) {
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(currentRect.x, currentRect.y, currentRect.width, currentRect.height);
      ctx.setLineDash([]);
      ctx.fillStyle = '#3b82f6';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('첫 번째 체크박스', currentRect.x, currentRect.y - 5);
    }

    const errorLabels = getErrorLabels(currentImageIndex);

    if (showPreview && previewBoxes.length > 0) {
      const drawnRegions = new Set();
      
      previewBoxes.forEach((box) => {
        let offsetX = 0;
        let offsetY = 0;
        
        if (isMovingRegion && box.regionId === movingRegionId) {
          offsetX = currentMoveOffset.x * scale;
          offsetY = currentMoveOffset.y * scale;
        }
        
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          box.x * scale + offsetX, 
          box.y * scale + offsetY, 
          box.width * scale, 
          box.height * scale
        );
        
        if (!drawnRegions.has(box.regionId)) {
          drawnRegions.add(box.regionId);
          ctx.fillStyle = '#3b82f6';
          ctx.font = 'bold 14px sans-serif';
          const chars = box.regionName.split('');
          chars.forEach((char, idx) => {
            ctx.fillText(
              char, 
              (box.x - 20) * scale + offsetX, 
              (box.y + 15 + idx * 16) * scale + offsetY
            );
          });
        }
      });
    }

    const currentBoxes = imageBoxes[currentImageIndex];
    if (currentBoxes && currentBoxes.length > 0) {
      const hasResult = allResults[currentImageIndex];
      const drawnRegions = new Set();
      
      currentBoxes.forEach((box) => {
        let offsetX = 0;
        let offsetY = 0;
        
        if (isMovingRegion && box.regionId === movingRegionId) {
          offsetX = currentMoveOffset.x * scale;
          offsetY = currentMoveOffset.y * scale;
        }
        
        const isErrorBox = errorLabels.includes(box.displayLabel);
        
        if (hasResult) {
          if (isErrorBox) {
            ctx.strokeStyle = '#eab308';
            ctx.lineWidth = 2;
          } else {
            ctx.strokeStyle = box.checked ? '#22c55e' : '#9ca3af';
            ctx.lineWidth = 1.5;
          }
          
          ctx.strokeRect(
            box.x * scale + offsetX, 
            box.y * scale + offsetY, 
            box.width * scale, 
            box.height * scale
          );
          
          if (box.checked) {
            ctx.fillStyle = isErrorBox ? 'rgba(234, 179, 8, 0.3)' : 'rgba(34, 197, 94, 0.3)';
            ctx.fillRect(
              box.x * scale + offsetX, 
              box.y * scale + offsetY, 
              box.width * scale, 
              box.height * scale
            );
          }
          
          if (!drawnRegions.has(box.regionId)) {
            drawnRegions.add(box.regionId);
            ctx.fillStyle = '#3b82f6';
            ctx.font = 'bold 14px sans-serif';
            const chars = box.regionName.split('');
            chars.forEach((char, idx) => {
              ctx.fillText(
                char, 
                (box.x - 20) * scale + offsetX, 
                (box.y + 15 + idx * 16) * scale + offsetY
              );
            });
          }
        } else {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            box.x * scale + offsetX, 
            box.y * scale + offsetY, 
            box.width * scale, 
            box.height * scale
          );
          
          if (!drawnRegions.has(box.regionId)) {
            drawnRegions.add(box.regionId);
            ctx.fillStyle = '#3b82f6';
            ctx.font = 'bold 14px sans-serif';
            const chars = box.regionName.split('');
            chars.forEach((char, idx) => {
              ctx.fillText(
                char, 
                (box.x - 20) * scale + offsetX, 
                (box.y + 15 + idx * 16) * scale + offsetY
              );
            });
          }
        }
      });
    }
  };

  const getCanvasMousePos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    
    if (images.length === 0) {
      return null;
    }
    
    const img = images[currentImageIndex].img;
    
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;
    
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const canvasX = clientX * scaleX;
    const canvasY = clientY * scaleY;
    
    const imgScaleX = img.width / canvas.width;
    const imgScaleY = img.height / canvas.height;
    
    const x = canvasX * imgScaleX;
    const y = canvasY * imgScaleY;
    
    return { x, y };
  };
  
  const handleCanvasClick = (e) => {
    if (images.length === 0) return;
    if (!allResults[currentImageIndex]) return;
    if (e.shiftKey) return;
    
    const pos = getCanvasMousePos(e);
    if (!pos) return;
    
    const currentBoxes = imageBoxes[currentImageIndex];
    if (!currentBoxes || currentBoxes.length === 0) return;
    
    const clickedBox = currentBoxes.find(box => {
      const boxX = box.x;
      const boxY = box.y;
      const boxW = box.width;
      const boxH = box.height;
      
      return pos.x >= boxX && pos.x <= boxX + boxW &&
             pos.y >= boxY && pos.y <= boxY + boxH;
    });
    
    if (clickedBox) {
      const newBoxes = currentBoxes.map(box => {
        if (box.displayLabel === clickedBox.displayLabel && box.choice === clickedBox.choice) {
          return { ...box, checked: !box.checked, manuallyEdited: true };
        }
        return box;
      });
      
      const newImageBoxes = [...imageBoxes];
      newImageBoxes[currentImageIndex] = newBoxes;
      setImageBoxes(newImageBoxes);
      
      const answers = {};
      const uniqueLabels = [...new Set(newBoxes.map(b => b.displayLabel))];
      
      uniqueLabels.forEach(label => {
        answers[label] = "";
      });
      
      newBoxes.forEach(box => {
        if (box.checked) {
          const currentAnswer = answers[box.displayLabel];
          
          if (currentAnswer === "") {
            answers[box.displayLabel] = box.choice.toString();
          } else {
            answers[box.displayLabel] = currentAnswer + "/" + box.choice;
          }
        }
      });

 const updatedResults = [...allResults];
  if (updatedResults[currentImageIndex]) {
    updatedResults[currentImageIndex] = {
      ...updatedResults[currentImageIndex],
      answers: answers
    };
    setAllResults(updatedResults);
  }

      
      const newResults = [...allResults];
      newResults[currentImageIndex] = {
        ...newResults[currentImageIndex],
        answers: answers
      };

      // ✅ 수험번호/생년월일 재계산 추가
      const updatedStudentInfo = getStudentInfo(newResults[currentImageIndex]);
      newResults[currentImageIndex].studentId = updatedStudentInfo.studentId;
      newResults[currentImageIndex].birthDate = updatedStudentInfo.birthDate;
      
      setAllResults(newResults);
      
            
      const toggleStatus = !clickedBox.checked ? 'ON' : 'OFF';
      setStatus(`박스 토글: ${clickedBox.displayLabel}-${clickedBox.choice} → ${toggleStatus}`);
      addLog(`박스 토글: ${clickedBox.displayLabel}-${clickedBox.choice} → ${toggleStatus}`, 'info');
    }
  };
  
  const handleMouseDown = (e) => {
    if (images.length === 0) return;
    
    const pos = getCanvasMousePos(e);
    if (!pos) return;
    
    if (e.shiftKey && (showPreview || imageBoxes[currentImageIndex])) {
      const currentBoxes = showPreview ? previewBoxes : imageBoxes[currentImageIndex];
      
      if (currentBoxes && currentBoxes.length > 0) {
        const scale = canvasRef.current.width / images[currentImageIndex].img.width;
        const clickedBox = currentBoxes.find(box => {
          const boxX = box.x * scale;
          const boxY = box.y * scale;
          const boxW = box.width * scale;
          const boxH = box.height * scale;
          
          const canvasPos = {
            x: pos.x * scale,
            y: pos.y * scale
          };
          
          return canvasPos.x >= boxX && canvasPos.x <= boxX + boxW &&
                 canvasPos.y >= boxY && canvasPos.y <= boxY + boxH;
        });
        
        if (clickedBox) {
          setIsMovingRegion(true);
          setMovingRegionId(clickedBox.regionId);
          setMoveStart(pos);
          setStatus(`Shift + 드래그로 "${clickedBox.regionName}" 영역 이동 중...`);
          return;
        }
      }
    }
    
    if (isSelectingFirstBox) {
      setSelectStart(pos);
    }
  };

  const handleMouseMove = (e) => {
    if (images.length === 0) return;
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const pos = getCanvasMousePos(e);
    if (!pos) return;
    
    if (isMovingRegion && moveStart && movingRegionId) {
      const deltaX = pos.x - moveStart.x;
      const deltaY = pos.y - moveStart.y;
      
      setCurrentMoveOffset({ x: deltaX, y: deltaY });
      setStatus(`이동 중... (${deltaX > 0 ? '+' : ''}${deltaX.toFixed(1)}, ${deltaY > 0 ? '+' : ''}${deltaY.toFixed(1)})`);
      return;
    }
    
    if (!isSelectingFirstBox) return;
    
    setMagnifierPos({
      clientX: e.clientX - rect.left,
      clientY: e.clientY - rect.top,
      imgX: pos.x,
      imgY: pos.y
    });
    
    if (!selectStart) return;
    
    const width = pos.x - selectStart.x;
    const height = pos.y - selectStart.y;
    const scale = canvas.width / images[currentImageIndex].img.width;
    
    setCurrentRect({
      x: (width > 0 ? selectStart.x : pos.x) * scale,
      y: (height > 0 ? selectStart.y : pos.y) * scale,
      width: Math.abs(width) * scale,
      height: Math.abs(height) * scale
    });
  };

  const handleMouseUp = (e) => {
    if (images.length === 0) return;
    
    const pos = getCanvasMousePos(e);
    if (!pos) return;
    
    if (isMovingRegion && moveStart && movingRegionId) {
      const deltaX = pos.x - moveStart.x;
      const deltaY = pos.y - moveStart.y;
      
      if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
        const currentRegionSet = getCurrentRegions();
        const updatedRegions = currentRegionSet.map(r => {
          if (r.id === movingRegionId) {
            return {
              ...r,
              firstBoxX: r.firstBoxX + deltaX,
              firstBoxY: r.firstBoxY + deltaY
            };
          }
          return r;
        });
        
        updateCurrentRegions(updatedRegions);
        
        if (showPreview) {
          setPreviewBoxes(generateAllBoxes(updatedRegions));
        }
        
        // 개별 설정인 경우 현재 이미지의 박스도 즉시 업데이트
if (isCurrentImageIndividual()) {
  const newBoxes = generateAllBoxes(updatedRegions);
  const oldBoxes = imageBoxes[currentImageIndex] || []; 

if (oldBoxes.length > 0) {
  newBoxes.forEach(newBox => {
    const oldBox = oldBoxes.find(ob => 
      ob.displayLabel === newBox.displayLabel && 
      ob.choice === newBox.choice
    );
    if (oldBox && oldBox.manuallyEdited) {
      // 수동으로 수정한 것은 유지
      newBox.checked = oldBox.checked;
      newBox.manuallyEdited = true;
    }
  });
}
          
          const newImageBoxes = [...imageBoxes];
          newImageBoxes[currentImageIndex] = newBoxes;
          setImageBoxes(newImageBoxes);
        }
        
        const movedRegion = currentRegionSet.find(r => r.id === movingRegionId);
        const logMessage = `"${movedRegion?.name}" 영역 이동 완료 (${deltaX > 0 ? '+' : ''}${deltaX.toFixed(1)}, ${deltaY > 0 ? '+' : ''}${deltaY.toFixed(1)})`;
        setStatus(logMessage);
        addLog(logMessage, 'success');
      } else {
        setStatus('이동 거리가 너무 작아 취소되었습니다');
      }
      
      setIsMovingRegion(false);
      setMovingRegionId(null);
      setMoveStart(null);
      setCurrentMoveOffset({ x: 0, y: 0 });
      return;
    }
    
    if (!selectStart || !isSelectingFirstBox || !selectingForRegionId) return;
    
    const width = pos.x - selectStart.x;
    const height = pos.y - selectStart.y;
    
    if (Math.abs(width) > 10 && Math.abs(height) > 10) {
      const currentRegionSet = getCurrentRegions();
      const targetRegion = currentRegionSet.find(r => r.id === selectingForRegionId);
      
      const actualX = width > 0 ? selectStart.x : pos.x;
      const actualY = height > 0 ? selectStart.y : pos.y;
      const actualWidth = Math.abs(width);
      const actualHeight = Math.abs(height);
      
      if (targetRegion && targetRegion.type === "vertical") {
        if (actualWidth > actualHeight) {
          window.alert('세로 영역은 세로로 길게 드래그하세요!\n(높이 > 너비)');
          setIsSelectingFirstBox(false);
          setSelectingForRegionId(null);
          setSelectStart(null);
          setCurrentRect(null);
          setMagnifierPos(null);
          return;
        }
      }
      
      const updatedRegions = currentRegionSet.map(r => 
        r.id === selectingForRegionId 
          ? {
              ...r,
              firstBoxX: actualX,
              firstBoxY: actualY,
              boxWidth: actualWidth,
              boxHeight: actualHeight
            }
          : r
      );
      
      updateCurrentRegions(updatedRegions);
      const logMessage = `${targetRegion?.name} 영역의 첫 박스 설정 완료 (${actualWidth.toFixed(1)} x ${actualHeight.toFixed(1)})`;
      setStatus(logMessage);
      addLog(logMessage, 'success');
      setIsSelectingFirstBox(false);
      setSelectingForRegionId(null);
      setShowPreview(true);
    }
    
    setSelectStart(null);
    setCurrentRect(null);
    setMagnifierPos(null);
  };

  const handleRegionDragStart = (e, index) => {
    setDraggedRegionIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleRegionDragOver = (e, index) => {
    e.preventDefault();
    if (draggedRegionIndex === null) return;
    e.dataTransfer.dropEffect = 'move';
  };

  const handleRegionDrop = (e, dropIndex) => {
    e.preventDefault();
    if (draggedRegionIndex === null || draggedRegionIndex === dropIndex) {
      setDraggedRegionIndex(null);
      return;
    }

    const currentRegionSet = getCurrentRegions();
    const newRegions = [...currentRegionSet];
    const [draggedRegion] = newRegions.splice(draggedRegionIndex, 1);
    newRegions.splice(dropIndex, 0, draggedRegion);

    updateCurrentRegions(newRegions);
    setDraggedRegionIndex(null);
    addLog('영역 순서가 변경되었습니다', 'info');
    setStatus('영역 순서가 변경되었습니다');
  };

  const handleRegionDragEnd = () => {
    setDraggedRegionIndex(null);
  };

const addRegion = () => {
  const currentRegionSet = getCurrentRegions();
  const newRegion = {
    id: Date.now(),
    name: `영역${currentRegionSet.length + 1}`,
    type: "horizontal",
    firstBoxX: 100,
    firstBoxY: 200,
    boxWidth: 18,
    boxHeight: 18,
    horizontalGap: 22,
    verticalGap: 20.5,
    choiceStartValue: "1",
    choiceEndValue: "4",
    questionCount: 25,
    columns: 1,
    digitsCount: 8,
    threshold: 20,
    isStudentId: false,
    isBirthDate: false,
    isSubject: false,      // 명시적 false
    isSubjectCode: false,  // 명시적 false
    subjectName: ""
  };
    
    const newRegions = [...currentRegionSet, newRegion];
    updateCurrentRegions(newRegions);
    
    if (showPreview) {
      setPreviewBoxes(generateAllBoxes(newRegions));
    }
    
    setSelectedRegionId(newRegion.id);
    addLog(`새 영역 추가: ${newRegion.name}`, 'success');
    setStatus('새 영역이 추가되었습니다');
  };

  const deleteRegion = (id) => {
    const currentRegionSet = getCurrentRegions();
    if (currentRegionSet.length === 1) {
      window.alert('최소 1개의 영역이 필요합니다');
      return;
    }
    
    const deletedRegion = currentRegionSet.find(r => r.id === id);
    const remainingRegions = currentRegionSet.filter(r => r.id !== id);
    if (selectedRegionId === id && remainingRegions.length > 0) {
      setSelectedRegionId(remainingRegions[0].id);
    }
    
    updateCurrentRegions(remainingRegions);
    
    const newImageBoxes = imageBoxes.map(boxes => {
      if (!boxes) return boxes;
      return boxes.filter(box => box.regionId !== id);
    });
    setImageBoxes(newImageBoxes);
    
    const newAllResults = allResults.map(result => {
      if (!result || !result.answers) return result;
      const newAnswers = { ...result.answers };
      Object.keys(newAnswers).forEach(key => {
        const regionName = currentRegionSet.find(r => r.id === id)?.name;
        if (regionName && key.startsWith(regionName + '-')) {
          delete newAnswers[key];
        }
      });
      return { ...result, answers: newAnswers };
    });
    setAllResults(newAllResults);
    
    if (showPreview) {
      setPreviewBoxes(generateAllBoxes(remainingRegions));
    }
    
    addLog(`영역 삭제: ${deletedRegion?.name}`, 'warning');
    setStatus('영역이 삭제되었습니다 (모든 이미지에서 즉시 제거됨)');
  };

  const updateRegion = (id, changes) => {
    const currentRegionSet = getCurrentRegions();

    if (changes.name !== undefined) {
      const newName = changes.name.trim();
      
      // 빈 문자열 검사
      if (newName === '') {
        alert('영역 이름을 입력하세요.');
        return;
      }
      
      // 중복 검사
      const duplicate = currentRegionSet.some(r => 
        r.id !== id && r.name === newName
      );
      
      if (duplicate) {
        alert(`이미 존재하는 이름입니다: ${newName}\n다른 이름을 사용하거나 국어(Ⅱ) 등으로 구분하세요.`);
        return;
      }
      
      // 기존 이름 찾기 (결과 key 변환용)
      const oldRegion = currentRegionSet.find(r => r.id === id);
      const oldName = oldRegion?.name;
      
      // 인식 결과 key 변환
      if (oldName && oldName !== newName && allResults.length > 0) {
        const updatedResults = allResults.map(result => {
          const newAnswers = {};
          Object.keys(result.answers).forEach(key => {
            if (key.startsWith(oldName + '-')) {
              const questionNum = key.substring(oldName.length);
              newAnswers[newName + questionNum] = result.answers[key];
            } else {
              newAnswers[key] = result.answers[key];
            }
          });
          return { ...result, answers: newAnswers };
        });
        setAllResults(updatedResults);
        addLog(`인식 결과 ${allResults.length}개의 key 변환: ${oldName} → ${newName}`, 'success');
      }
      
      changes.name = newName;
    }
    
    
    
    const updatedRegions = currentRegionSet.map(r => {
      if (r.id === id) {
        return { ...r, ...changes };
      } else {
        const updates = {};
        if (changes[`_clear_${r.id}_studentId`]) {
          updates.isStudentId = false;
        }
        if (changes[`_clear_${r.id}_birthDate`]) {
          updates.isBirthDate = false;
        }
        return Object.keys(updates).length > 0 ? { ...r, ...updates } : r;
      }
    });
    
    updateCurrentRegions(updatedRegions);
    
    if (showPreview) {
      setPreviewBoxes(generateAllBoxes(updatedRegions));
    }
  };

  const duplicateRegion = (id) => {
    const currentRegionSet = getCurrentRegions();
    const region = currentRegionSet.find(r => r.id === id);
    const regionIndex = currentRegionSet.findIndex(r => r.id === id);
    
    const newFirstBoxX = region.firstBoxX + 300;
    
    const newRegion = {
      ...region,
      id: Date.now(),
      name: region.name + " 복사",
      firstBoxX: newFirstBoxX,
      isStudentId: false,
      isBirthDate: false
    };
    
    const newRegions = [...currentRegionSet];
    newRegions.splice(regionIndex + 1, 0, newRegion);
    updateCurrentRegions(newRegions);
    
    if (showPreview) {
      setPreviewBoxes(generateAllBoxes(newRegions));
    }
    
    setSelectedRegionId(newRegion.id);
    addLog(`영역 복제: ${region.name} → ${newRegion.name} (X+300)`, 'success');
    setStatus(`영역이 복제되었습니다 (새 X: ${newFirstBoxX.toFixed(1)}) - 즉시 표시됨`);
  };

  const startSelectingFirstBox = (regionId) => {
    setIsSelectingFirstBox(true);
    setSelectingForRegionId(regionId);
    setShowPreview(false);
    setStatus('이미지에서 첫 번째 체크박스를 드래그하여 선택하세요');
    addLog('첫 박스 선택 모드 시작', 'info');
  };

  const confirmRegions = () => {
    const currentRegionSet = getCurrentRegions();
    const boxes = generateAllBoxes(currentRegionSet);
    
    if (isCurrentImageIndividual()) {
      const newImageBoxes = [...imageBoxes];
      newImageBoxes[currentImageIndex] = boxes;
      setImageBoxes(newImageBoxes);
    } else {
      const newImageBoxes = [...imageBoxes];
      for (let i = 0; i < images.length; i++) {
        if (!imageIndividualSettings[i]) {
          newImageBoxes[i] = JSON.parse(JSON.stringify(boxes));
        }
      }
      setImageBoxes(newImageBoxes);
    }
    
    setShowPreview(false);
    addLog(`영역 확정: ${boxes.length}개 박스 생성`, 'success');
    setStatus(`${boxes.length}개 박스 영역이 확정되었습니다 (모든 이미지에 적용)`);
  };

// 과목코드 2단계 매핑
const mapSubjectCode = (detectedCode) => {
  // 1단계: OMR 코드 → 실제 과목명
  const mappedSubject = examInfo.subjectCodeMapping[detectedCode];
  
  if (!mappedSubject) {
    return {
      finalSubject: `미지정코드(${detectedCode})`,
      status: 'code_failed',
      originalCode: detectedCode,
      mappedName: null
    };
  }
  
  // 2단계: 실제 과목명이 시험과목에 있는지 확인
  const isInExamSubjects = examInfo.examSubjects.some(s => s === mappedSubject);
  
  if (!isInExamSubjects) {
    return {
      finalSubject: `미지정과목(${mappedSubject})`,
      status: 'subject_failed',
      originalCode: detectedCode,
      mappedName: mappedSubject
    };
  }
  
  return {
    finalSubject: mappedSubject,
    status: 'success',
    originalCode: detectedCode,
    mappedName: mappedSubject
  };
};

// 영역을 과목별로 그룹화
const groupRegionsBySubject = (regionsToUse) => {
  const subjectGroups = {};
  
  regionsToUse.forEach(region => {
    if (region.isSubject && region.subjectName) {
      if (!subjectGroups[region.subjectName]) {
        subjectGroups[region.subjectName] = [];
      }
      subjectGroups[region.subjectName].push(region);
    }
  });
  
  return subjectGroups;
};

const recognizeOMR = () => {
    const currentBoxes = imageBoxes[currentImageIndex];
    if (!currentBoxes || currentBoxes.length === 0) {
      window.alert('먼저 영역을 확정하세요');
      return;
    }
    
    // 수동 수정 확인 추가
    if (hasManualEdits(currentImageIndex)) {
      if (!window.confirm('수동으로 수정한 값이 있습니다.\n인식을 다시 실행하면 수정한 값이 사라집니다.\n계속하시겠습니까?')) {
        return;
      }
    }

    const currentImage = images[currentImageIndex];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = currentImage.img;
    
    canvas.width = img.width;
    canvas.height = img.height;
    
    ctx.filter = `brightness(${currentImage.brightness}%) contrast(${currentImage.contrast}%)`;
    ctx.drawImage(img, 0, 0);
    ctx.filter = 'none';

    const currentRegionSet = getCurrentRegions();
    
    const processedBoxes = currentBoxes.map(box => {
      const x = Math.max(0, Math.floor(box.x));
      const y = Math.max(0, Math.floor(box.y));
      const w = Math.min(Math.floor(box.width), canvas.width - x);
      const h = Math.min(Math.floor(box.height), canvas.height - y);
      
      if (w <= 0 || h <= 0) return { ...box, checked: false };
      
      const imageData = ctx.getImageData(x, y, w, h);
      const pixels = imageData.data;
      let darkPixels = 0;
      const totalPixels = pixels.length / 4;

      for (let i = 0; i < pixels.length; i += 4) {
        const brightness = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
        if (brightness < 128) darkPixels++;
      }

      const fillRatio = darkPixels / totalPixels;
      
      const region = currentRegionSet.find(r => r.id === box.regionId);
      const boxThreshold = region?.threshold || threshold;
      
      return { ...box, checked: fillRatio > (boxThreshold / 100) };
    });

    const newImageBoxes = [...imageBoxes];
    newImageBoxes[currentImageIndex] = processedBoxes;
    setImageBoxes(newImageBoxes);

    const answers = {};
    const uniqueLabels = [...new Set(currentBoxes.map(b => b.displayLabel))];
    
    uniqueLabels.forEach(label => {
      answers[label] = "";
    });
    
    processedBoxes.forEach(box => {
      if (box.checked) {
        const currentAnswer = answers[box.displayLabel];
        
        if (currentAnswer === "") {
          answers[box.displayLabel] = box.choice.toString();
        } else {
          answers[box.displayLabel] = currentAnswer + "/" + box.choice;
        }
      }
    });

// 수험번호/생년월일 추출
let studentId = '';
let birthDate = '';
const subjectMapping = {};
const subjectCodeInfo = {};

// const currentRegionSet = getCurrentRegions();  ← 이 줄 삭제!
// 이미 위에 선언되어 있음

currentRegionSet.forEach(region => {
 // 수험번호 (여러 영역 합치기)
if (region.isStudentId && region.type === "vertical") {
  const values = [];
  for (let j = 1; j <= region.digitsCount; j++) {
    const label = `${region.name}-${j}`;
    values.push(answers[label] || '');
  }
  studentId += values.join('');  // ✅ += 로 누적
}

// 생년월일 (여러 영역 합치기)
if (region.isBirthDate && region.type === "vertical") {
  const values = [];
  for (let j = 1; j <= region.digitsCount; j++) {
    const label = `${region.name}-${j}`;
    values.push(answers[label] || '');
  }
  birthDate += values.join('');  // ✅ += 로 누적
}
  
  // 일반 과목 매핑
  if (region.isSubject && region.subjectName) {
    subjectMapping[region.name] = region.subjectName;
  }
  
// 과목코드 처리
if (region.isSubjectCode && region.type === "vertical") {
  const codeDigits = [];
  for (let j = 1; j <= region.digitsCount; j++) {
    const label = `${region.name}-${j}`;
    codeDigits.push(answers[label] || '');
  }
  const detectedCode = codeDigits.join('');
  
  console.log('과목코드 읽기:', {
    regionName: region.name,
    digitsCount: region.digitsCount,
    codeDigits: codeDigits,
    detectedCode: detectedCode
  });
  
  if (detectedCode) {
    const mappingResult = mapSubjectCode(detectedCode);
    console.log('매핑 결과:', mappingResult);
    subjectCodeInfo[region.name] = mappingResult;
    subjectMapping[region.name] = mappingResult.finalSubject;
  }
}
});

const result = {
  imageName: currentImage.name,
  studentId: studentId,
  birthDate: birthDate,
  answers: answers,
  subjectMapping: subjectMapping,
  subjectCodeInfo: subjectCodeInfo
};

    const newResults = [...allResults];
    newResults[currentImageIndex] = result;
    setAllResults(newResults);
    
    const hasDuplicate = Object.values(answers).some(answer => answer && answer.includes('/'));
    const hasEmpty = Object.values(answers).some(answer => answer === '');
    
    const statusMsg = `${currentImage.name} 인식 완료 ${(hasDuplicate || hasEmpty) ? '⚠️' : '✅'}`;
    setStatus(statusMsg);
    addLog(statusMsg, (hasDuplicate || hasEmpty) ? 'warning' : 'success');
  };

const recognizeAll = async () => {
  if (images.length === 0) {
    window.alert('이미지를 먼저 업로드하세요');
    return;
  }
  
  // 전체 이미지에서 수동 수정 확인
  const hasAnyManualEdits = imageBoxes.some((boxes, idx) => 
    boxes && boxes.some(box => box.manuallyEdited)
  );
  
  if (hasAnyManualEdits) {
    if (!window.confirm('일부 이미지에 수동으로 수정한 값이 있습니다.\n전체 인식을 실행하면 수정한 값이 사라집니다.\n계속하시겠습니까?')) {
      return;
    }
  }


    addLog('전체 인식 시작', 'info');
    const newResults = [];
    const newImageBoxes = [...imageBoxes];

    for (let i = 0; i < images.length; i++) {
      setStatus(`처리 중: ${i + 1}/${images.length}`);
      
      const currentImage = images[i];
      
      let regionsForThisImage;
      if (imageIndividualSettings[i] && individualRegions[i]) {
        regionsForThisImage = individualRegions[i];
      } else {
        regionsForThisImage = regions;
      }
      
      const newBoxes = generateAllBoxes(regionsForThisImage);
      
      const oldBoxes = imageBoxes[i] || [];
      if (oldBoxes.length > 0) {
        newBoxes.forEach(newBox => {
          const oldBox = oldBoxes.find(ob => 
            ob.displayLabel === newBox.displayLabel && 
            ob.choice === newBox.choice
          );
          if (oldBox) {
            newBox.checked = oldBox.checked;
          }
        });
      }
      
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = currentImage.img;
      
      canvas.width = img.width;
      canvas.height = img.height;
      
      ctx.filter = `brightness(${currentImage.brightness}%) contrast(${currentImage.contrast}%)`;
      ctx.drawImage(img, 0, 0);
      ctx.filter = 'none';

      const processedBoxes = newBoxes.map(box => {
        const x = Math.max(0, Math.floor(box.x));
        const y = Math.max(0, Math.floor(box.y));
        const w = Math.min(Math.floor(box.width), canvas.width - x);
        const h = Math.min(Math.floor(box.height), canvas.height - y);
        
        if (w <= 0 || h <= 0) return { ...box, checked: false };
        
        const imageData = ctx.getImageData(x, y, w, h);
        const pixels = imageData.data;
        let darkPixels = 0;
        const totalPixels = pixels.length / 4;

        for (let j = 0; j < pixels.length; j += 4) {
          const brightness = (pixels[j] + pixels[j + 1] + pixels[j + 2]) / 3;
          if (brightness < 128) darkPixels++;
        }

        const fillRatio = darkPixels / totalPixels;
        
        const region = regionsForThisImage.find(r => r.id === box.regionId);
        const boxThreshold = region?.threshold || threshold;
        
        return { ...box, checked: fillRatio > (boxThreshold / 100) };
      });

      newImageBoxes[i] = processedBoxes;

      const answers = {};
      const uniqueLabels = [...new Set(newBoxes.map(b => b.displayLabel))];
      
      uniqueLabels.forEach(label => {
        answers[label] = "";
      });
      
      processedBoxes.forEach(box => {
        if (box.checked) {
          const currentAnswer = answers[box.displayLabel];
          
          if (currentAnswer === "") {
            answers[box.displayLabel] = box.choice.toString();
          } else {
            answers[box.displayLabel] = currentAnswer + "/" + box.choice;
          }
        }
      });

// 수험번호/생년월일 추출
let studentIdParts = [];  // 수험번호 부분들을 저장할 배열
let birthDateParts = [];  // 생년월일 부분들을 저장할 배열
const subjectMapping = {};
const subjectCodeInfo = {};

// 영역들을 이름순으로 정렬하여 처리
const sortedRegionsForThisImage = [...regionsForThisImage].sort((a, b) => {
  return a.name.localeCompare(b.name);
});

console.log(`🟠 이미지 ${i+1} 수험번호/생년월일 처리 시작`);
console.log('🟠 처리할 영역들:', sortedRegionsForThisImage.map(r => ({
  name: r.name,
  isStudentId: r.isStudentId,
  isBirthDate: r.isBirthDate
})));

sortedRegionsForThisImage.forEach(region => {
  // 수험번호 - 누적하여 저장
  if (region.isStudentId && region.type === "vertical") {
    const values = [];
    for (let j = 1; j <= region.digitsCount; j++) {
      const label = `${region.name}-${j}`;
      values.push(answers[label] || '');
    }
    const partValue = values.join('');
    studentIdParts.push(partValue);  // 덮어쓰지 않고 추가
    console.log('🟠 수험번호 영역 처리:', {
      regionName: region.name,
      values: values,
      partValue: partValue,
      현재누적: studentIdParts
    });
  }
  
  // 생년월일 - 누적하여 저장
  if (region.isBirthDate && region.type === "vertical") {
    const values = [];
    for (let j = 1; j <= region.digitsCount; j++) {
      const label = `${region.name}-${j}`;
      values.push(answers[label] || '');
    }
    const partValue = values.join('');
    birthDateParts.push(partValue);  // 덮어쓰지 않고 추가
    console.log('🟠 생년월일 영역 처리:', {
      regionName: region.name,
      values: values,
      partValue: partValue,
      현재누적: birthDateParts
    });
  }
  
  // 일반 과목 매핑
  if (region.isSubject && region.subjectName) {
    subjectMapping[region.name] = region.subjectName;
  }
  
// 과목코드 처리
if (region.isSubjectCode && region.type === "vertical") {
  const codeDigits = [];
  for (let j = 1; j <= region.digitsCount; j++) {
    const label = `${region.name}-${j}`;
    codeDigits.push(answers[label] || '');
  }
  const detectedCode = codeDigits.join('');
  
  console.log('과목코드 읽기:', {
    regionName: region.name,
    digitsCount: region.digitsCount,
    codeDigits: codeDigits,
    detectedCode: detectedCode
  });
  
  if (detectedCode) {
    const mappingResult = mapSubjectCode(detectedCode);
    subjectCodeInfo[region.name] = mappingResult;
    subjectMapping[region.name] = mappingResult.finalSubject;
  }
}
});

// 모든 부분을 합쳐서 최종 수험번호와 생년월일 생성
const finalStudentId = studentIdParts.join('');
const finalBirthDate = birthDateParts.join('');

console.log('✅ 최종 수험생 정보:', {
  수험번호부분들: studentIdParts,
  최종수험번호: finalStudentId,
  생년월일부분들: birthDateParts,
  최종생년월일: finalBirthDate
});

newResults[i] = {
  imageName: currentImage.name,
  studentId: finalStudentId,  // 합쳐진 수험번호
  birthDate: finalBirthDate,   // 합쳐진 생년월일
  answers: answers,
  subjectMapping: subjectMapping,
  subjectCodeInfo: subjectCodeInfo
};
      
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    setImageBoxes(newImageBoxes);
    setAllResults(newResults);
    
    let issueCount = 0;
    for (let i = 0; i < images.length; i++) {
      if (hasImageIssues(i)) {
        issueCount++;
      }
    }
    
    const finalMsg = `전체 인식 완료: ${images.length}개 이미지 (⚠️ 문제: ${issueCount}개)`;
    setStatus(finalMsg);
    addLog(finalMsg, issueCount > 0 ? 'warning' : 'success');
    
if (issueCount > 0) {
  window.alert(`전체 인식 완료!\n${images.length}개 이미지\n\n⚠️ 주의: ${issueCount}개 이미지에 중복체크 또는 미체크가 있습니다.\n빨간색으로 표시된 이미지를 확인하세요.`);
} else {
  window.alert(`전체 인식 완료!\n${images.length}개 이미지\n✅ 모든 이미지 정상`);
}

// ✅ [전체 인식]은 스캔만 수행, onScanComplete 호출 안 함
// ✅ [결과 확정] 버튼을 눌러야 StudentDataManager로 데이터 전송
console.log('✅ [전체 인식] 완료 - 스캔만 수행됨');
console.log('전송 데이터:', newResults[0]);

// 🆕 결과확정 필요 플래그 설정
onDataModified?.(); // 부모에게 알림

// 🆕 포커스 해제하여 입력 필드 사용 가능하게 함
if (document.activeElement) {
  document.activeElement.blur();
}

  };

  const saveCSV = async () => {
    if (allResults.length === 0) {
      window.alert('먼저 OMR 인식을 실행하세요');
      return;
    }

    const orderedLabels = [];
    
    regions.forEach(region => {
      if (region.type === "horizontal") {
        for (let col = 0; col < region.columns; col++) {
          for (let q = 0; q < region.questionCount; q++) {
            const questionNum = col * region.questionCount + q + 1;
            orderedLabels.push(`${region.name}-${questionNum}`);
          }
        }
      } else {
        for (let digit = 0; digit < region.digitsCount; digit++) {
          orderedLabels.push(`${region.name}-${digit + 1}`);
        }
      }
    });

    const headers = ['파일명', ...orderedLabels];

    let csv = headers.join(',') + '\n';
    
    allResults.forEach(result => {
      if (!result) return;
      
      const row = [result.imageName];
      orderedLabels.forEach(label => {
        row.push(result.answers[label] || '');
      });
      csv += row.join(',') + '\n';
    });

    const examPrefix = getExamPrefix();
    const defaultName = `${examPrefix}${getCurrentDateTime()}.csv`;

    if (window.electronAPI && window.electronAPI.saveCSV) {
      try {
        await window.electronAPI.saveCSV(csv, defaultName);
        addLog('CSV 저장 완료', 'success');
        setStatus('CSV 저장 완료');
      } catch (error) {
        addLog('CSV 저장 실패', 'error');
        setStatus('CSV 저장 실패');
      }
    } else {
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', defaultName);
      link.click();
      addLog('CSV 저장 완료 (브라우저)', 'success');
      setStatus('CSV 저장 완료 (브라우저 모드)');
    }
  };

  const saveTemplate = async () => {
    const examPrefix = getExamPrefix();
    const defaultName = `${examPrefix}${getCurrentDateTime()}_template.json`;

    const templateData = {
      regions,
      threshold,
      examInfo
    };

    if (window.electronAPI && window.electronAPI.saveTemplate) {
      try {
        await window.electronAPI.saveTemplate(JSON.stringify(templateData, null, 2), defaultName);
        addLog('템플릿 저장 완료', 'success');
        setStatus('템플릿 저장 완료');
      } catch (error) {
        addLog('템플릿 저장 실패', 'error');
        setStatus('템플릿 저장 실패');
      }
    } else {
      const blob = new Blob([JSON.stringify(templateData, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', defaultName);
      link.click();
      addLog('템플릿 저장 완료 (브라우저)', 'success');
      setStatus('템플릿 저장 완료 (브라우저 모드)');
    }
  };

  const loadTemplate = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const templateData = JSON.parse(event.target.result);
          setRegions(templateData.regions);
          setThreshold(templateData.threshold || 20);
          if (templateData.examInfo) {
            setExamInfo(templateData.examInfo);
          }
          setShowPreview(true);
          addLog('템플릿 로드 완료', 'success');
          setStatus('템플릿 로드 완료 - 미리보기 ON');
        } catch (error) {
          addLog('템플릿 로드 실패', 'error');
          setStatus('템플릿 로드 실패');
        }
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleImagesUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setStatus(`${files.length}개 이미지 로딩 중...`);
    const newImages = [];
    let loaded = 0;

    files.forEach((file, index) => {
      if (!file.type.startsWith('image/')) {
        loaded++;
        return;
      }
      
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          newImages[index] = {
            src: event.target.result,
            name: file.name,
            img: img,
            brightness: 100,
            contrast: 100
          };
          
          loaded++;
          
          if (loaded === files.length) {
            setImages(newImages.filter(img => img));
            setCurrentImageIndex(0);
            setImageBoxes([]);
            setAllResults([]);
            setImageIndividualSettings([]);
            setIndividualRegions([]);
            setSelectedImages([]);
            const count = newImages.filter(img => img).length;
            addLog(`${count}개 이미지 업로드`, 'success');
            setStatus(`${count}개 이미지 로드 완료`);
            onDataModified?.(); // 🆕 추가
          }
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const handleAdditionalImagesUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setStatus(`${files.length}개 이미지 추가 로딩 중...`);
    const additionalImages = [];
    let loaded = 0;

    files.forEach((file, index) => {
      if (!file.type.startsWith('image/')) {
        loaded++;
        return;
      }
      
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          additionalImages[index] = {
            src: event.target.result,
            name: file.name,
            img: img,
            brightness: 100,
            contrast: 100
          };
          
          loaded++;
          
          if (loaded === files.length) {
            const validImages = additionalImages.filter(img => img);
            setImages([...images, ...validImages]);
            addLog(`${validImages.length}개 이미지 추가`, 'success');
            setStatus(`${validImages.length}개 이미지 추가 완료 (총 ${images.length + validImages.length}개)`);
            onDataModified?.(); // 🆕 추가
          }
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const saveSession = async () => {
    if (images.length === 0) {
      window.alert('저장할 이미지가 없습니다');
      return;
    }

    const sessionData = {
      examInfo,
      regions,
      threshold,
      imageIndividualSettings,
      individualRegions,
      imageBoxes,
      allResults,
      images: images.map(img => ({
        name: img.name,
        src: img.src,
        brightness: img.brightness,
        contrast: img.contrast
      }))
    };

    const folderName = getSessionFolderName();

    if (window.electronAPI && window.electronAPI.saveSession) {
      try {
        await window.electronAPI.saveSession(JSON.stringify(sessionData, null, 2), folderName);
        addLog('세션 저장 완료', 'success');
        setStatus('세션 저장 완료');
      } catch (error) {
        addLog('세션 저장 실패', 'error');
        setStatus('세션 저장 실패');
      }
    } else {
      const blob = new Blob([JSON.stringify(sessionData, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `${folderName}_session.json`);
      link.click();
      addLog('세션 저장 완료 (브라우저)', 'success');
      setStatus('세션 저장 완료 (브라우저 모드 - 이미지 포함)');
    }
  };

  const loadSession = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const sessionData = JSON.parse(event.target.result);
          
          setExamInfo(sessionData.examInfo || { examName: '', examType: '', examDate: '', examSubjects: [''] });
          setRegions(sessionData.regions || []);
          setThreshold(sessionData.threshold || 20);
          setImageIndividualSettings(sessionData.imageIndividualSettings || []);
          setIndividualRegions(sessionData.individualRegions || []);
          setImageBoxes(sessionData.imageBoxes || []);
          setAllResults(sessionData.allResults || []);
          
          if (sessionData.images && sessionData.images.length > 0) {
            const loadedImages = [];
            for (const imgData of sessionData.images) {
              const img = new Image();
              await new Promise((resolve) => {
                img.onload = () => {
                  loadedImages.push({
                    src: imgData.src,
                    name: imgData.name,
                    img: img,
                    brightness: imgData.brightness || 100,
                    contrast: imgData.contrast || 100
                  });
                  resolve();
                };
                img.src = imgData.src;
              });
            }
            setImages(loadedImages);
            setCurrentImageIndex(0);
          }
          
          addLog('세션 로드 완료', 'success');
          setStatus('세션 로드 완료');
        } catch (error) {
          addLog('세션 로드 실패', 'error');
          setStatus('세션 로드 실패');
          console.error(error);
        }
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const saveResultImage = async (imageIndex) => {
    const result = allResults[imageIndex];
    if (!result) {
      window.alert('인식 결과가 없습니다');
      return;
    }

    const image = images[imageIndex];
    const boxes = imageBoxes[imageIndex];
    
    if (!boxes || boxes.length === 0) {
      window.alert('박스 정보가 없습니다');
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = image.img;

    canvas.width = img.width;
    canvas.height = img.height;

    ctx.filter = `brightness(${image.brightness}%) contrast(${image.contrast}%)`;
    ctx.drawImage(img, 0, 0);
    ctx.filter = 'none';

    boxes.forEach(box => {
      if (box.checked) {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
        ctx.fillRect(box.x, box.y, box.width, box.height);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2;
        ctx.strokeRect(box.x, box.y, box.width, box.height);
      } else {
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 1;
        ctx.strokeRect(box.x, box.y, box.width, box.height);
      }
    });

    const { studentId, birthDate } = getStudentInfo(result);
    const examPrefix = getExamPrefix();
    const dateTime = getCurrentDateTime();
    const studentInfo = [studentId, birthDate].filter(s => s).join('_');
    const fileName = `${examPrefix}${dateTime}_${studentInfo ? studentInfo + '_' : ''}${String(imageIndex + 1).padStart(3, '0')}.jpg`;

    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.click();
      URL.revokeObjectURL(url);
    }, 'image/jpeg', 0.9);

    addLog(`이미지 저장: ${fileName}`, 'success');
    setStatus(`이미지 저장 완료: ${fileName}`);
  };

  const saveSelectedImages = async () => {
    if (selectedImages.length === 0) {
      window.alert('저장할 이미지를 선택하세요');
      return;
    }

    if (window.electronAPI && window.electronAPI.selectFolder) {
      try {
        const folderPath = await window.electronAPI.selectFolder();
        if (!folderPath) {
          setStatus('폴더 선택 취소됨');
          return;
        }

        const examPrefix = getExamPrefix();
        const dateTime = getCurrentDateTime();

        for (let i = 0; i < selectedImages.length; i++) {
          const idx = selectedImages[i];
          const result = allResults[idx];
          if (!result) continue;

          const image = images[idx];
          const boxes = imageBoxes[idx];
          
          if (!boxes || boxes.length === 0) continue;

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const img = image.img;

          canvas.width = img.width;
          canvas.height = img.height;

          ctx.filter = `brightness(${image.brightness}%) contrast(${image.contrast}%)`;
          ctx.drawImage(img, 0, 0);
          ctx.filter = 'none';

          boxes.forEach(box => {
            if (box.checked) {
              ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
              ctx.fillRect(box.x, box.y, box.width, box.height);
              ctx.strokeStyle = '#22c55e';
              ctx.lineWidth = 2;
              ctx.strokeRect(box.x, box.y, box.width, box.height);
            } else {
              ctx.strokeStyle = '#9ca3af';
              ctx.lineWidth = 1;
              ctx.strokeRect(box.x, box.y, box.width, box.height);
            }
          });

          const { studentId, birthDate } = getStudentInfo(result);
          const studentInfo = [studentId, birthDate].filter(s => s).join('_');
          const fileName = `${examPrefix}${dateTime}_${studentInfo ? studentInfo + '_' : ''}${String(idx + 1).padStart(3, '0')}.jpg`;

          const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
          await window.electronAPI.saveImageFile(folderPath, fileName, dataUrl);
          
          setStatus(`이미지 저장 중: ${i + 1}/${selectedImages.length}`);
        }

        addLog(`선택 이미지 저장 완료: ${selectedImages.length}개`, 'success');
        setStatus(`선택 이미지 저장 완료: ${selectedImages.length}개`);
      } catch (error) {
        addLog('이미지 저장 실패', 'error');
        setStatus('이미지 저장 실패');
      }
    } else {
      const examPrefix = getExamPrefix();
      
      for (let i = 0; i < selectedImages.length; i++) {
        const idx = selectedImages[i];
        const result = allResults[idx];
        if (!result) continue;

        const image = images[idx];
        const boxes = imageBoxes[idx];
        
        if (!boxes || boxes.length === 0) continue;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = image.img;

        canvas.width = img.width;
        canvas.height = img.height;

        ctx.filter = `brightness(${image.brightness}%) contrast(${image.contrast}%)`;
        ctx.drawImage(img, 0, 0);
        ctx.filter = 'none';

        boxes.forEach(box => {
          if (box.checked) {
            ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
            ctx.fillRect(box.x, box.y, box.width, box.height);
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 2;
            ctx.strokeRect(box.x, box.y, box.width, box.height);
          } else {
            ctx.strokeStyle = '#9ca3af';
            ctx.lineWidth = 1;
            ctx.strokeRect(box.x, box.y, box.width, box.height);
          }
        });

        const { studentId, birthDate } = getStudentInfo(result);
        const dateTime = getCurrentDateTime();
        const studentInfo = [studentId, birthDate].filter(s => s).join('_');
        const fileName = `${examPrefix}${dateTime}_${studentInfo ? studentInfo + '_' : ''}${String(idx + 1).padStart(3, '0')}.jpg`;

        await new Promise((resolve) => {
          canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', fileName);
            link.click();
            URL.revokeObjectURL(url);
            
            setStatus(`이미지 저장 중: ${i + 1}/${selectedImages.length}`);
            setTimeout(resolve, 100);
          }, 'image/jpeg', 0.9);
        });
      }

      addLog(`선택 이미지 저장 완료: ${selectedImages.length}개`, 'success');
      setStatus(`선택 이미지 저장 완료: ${selectedImages.length}개 (브라우저 모드)`);
    }
  };

  const saveAllResultImages = async () => {
    if (allResults.length === 0) {
      window.alert('먼저 OMR 인식을 실행하세요');
      return;
    }

    const confirmed = window.confirm(`${allResults.length}개의 결과 이미지를 저장하시겠습니까?`);
    if (!confirmed) return;

    if (window.electronAPI && window.electronAPI.selectFolder) {
      try {
        const folderPath = await window.electronAPI.selectFolder();
        if (!folderPath) {
          setStatus('폴더 선택 취소됨');
          return;
        }

        setStatus('결과 이미지 생성 중...');
        const examPrefix = getExamPrefix();
        const dateTime = getCurrentDateTime();

        for (let i = 0; i < allResults.length; i++) {
          const result = allResults[i];
          if (!result) continue;

          const image = images[i];
          const boxes = imageBoxes[i];
          
          if (!boxes || boxes.length === 0) continue;

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const img = image.img;

          canvas.width = img.width;
          canvas.height = img.height;

          ctx.filter = `brightness(${image.brightness}%) contrast(${image.contrast}%)`;
          ctx.drawImage(img, 0, 0);
          ctx.filter = 'none';

          boxes.forEach(box => {
            if (box.checked) {
              ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
              ctx.fillRect(box.x, box.y, box.width, box.height);
              ctx.strokeStyle = '#22c55e';
              ctx.lineWidth = 2;
              ctx.strokeRect(box.x, box.y, box.width, box.height);
            } else {
              ctx.strokeStyle = '#9ca3af';
              ctx.lineWidth = 1;
              ctx.strokeRect(box.x, box.y, box.width, box.height);
            }
          });

          const { studentId, birthDate } = getStudentInfo(result);
          const studentInfo = [studentId, birthDate].filter(s => s).join('_');
          const fileName = `${examPrefix}${dateTime}_${studentInfo ? studentInfo + '_' : ''}${String(i + 1).padStart(3, '0')}.jpg`;

          const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
          await window.electronAPI.saveImageFile(folderPath, fileName, dataUrl);
          
          setStatus(`이미지 저장 중: ${i + 1}/${allResults.length}`);
        }

        addLog(`전체 이미지 저장 완료: ${allResults.length}개`, 'success');
        setStatus(`결과 이미지 저장 완료: ${allResults.length}개`);
      } catch (error) {
        addLog('이미지 저장 실패', 'error');
        setStatus('이미지 저장 실패');
      }
    } else {
      setStatus('결과 이미지 생성 중...');
      const examPrefix = getExamPrefix();

      for (let i = 0; i < allResults.length; i++) {
        const result = allResults[i];
        if (!result) continue;

        const image = images[i];
        const boxes = imageBoxes[i];
        
        if (!boxes || boxes.length === 0) continue;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = image.img;

        canvas.width = img.width;
        canvas.height = img.height;

        ctx.filter = `brightness(${image.brightness}%) contrast(${image.contrast}%)`;
        ctx.drawImage(img, 0, 0);
        ctx.filter = 'none';

        boxes.forEach(box => {
          if (box.checked) {
            ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
            ctx.fillRect(box.x, box.y, box.width, box.height);
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 2;
            ctx.strokeRect(box.x, box.y, box.width, box.height);
          } else {
            ctx.strokeStyle = '#9ca3af';
            ctx.lineWidth = 1;
            ctx.strokeRect(box.x, box.y, box.width, box.height);
          }
        });

        const { studentId, birthDate } = getStudentInfo(result);
        const dateTime = getCurrentDateTime();
        const studentInfo = [studentId, birthDate].filter(s => s).join('_');
        const fileName = `${examPrefix}${dateTime}_${studentInfo ? studentInfo + '_' : ''}${String(i + 1).padStart(3, '0')}.jpg`;

        await new Promise((resolve) => {
          canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', fileName);
            link.click();
            URL.revokeObjectURL(url);
            
            setStatus(`이미지 저장 중: ${i + 1}/${allResults.length}`);
            setTimeout(resolve, 100);
          }, 'image/jpeg', 0.9);
        });
      }

      addLog(`전체 이미지 저장 완료: ${allResults.length}개`, 'success');
      setStatus(`결과 이미지 저장 완료: ${allResults.length}개 (브라우저 모드)`);
    }
  };

  const deleteImage = (index) => {
    const confirmed = window.confirm(`이미지 ${index + 1}을(를) 삭제하시겠습니까?`);
    if (!confirmed) return;
    
    const newImages = images.filter((_, i) => i !== index);
    const newImageBoxes = imageBoxes.filter((_, i) => i !== index);
    const newAllResults = allResults.filter((_, i) => i !== index);
    const newImageIndividualSettings = imageIndividualSettings.filter((_, i) => i !== index);
    const newIndividualRegions = individualRegions.filter((_, i) => i !== index);
    const newSelectedImages = selectedImages.filter(i => i !== index).map(i => i > index ? i - 1 : i);
    
    setImages(newImages);
    setImageBoxes(newImageBoxes);
    setAllResults(newAllResults);
    setImageIndividualSettings(newImageIndividualSettings);
    setIndividualRegions(newIndividualRegions);
    setSelectedImages(newSelectedImages);
    
    if (currentImageIndex >= newImages.length && newImages.length > 0) {
      setCurrentImageIndex(newImages.length - 1);
    } else if (newImages.length === 0) {
      setCurrentImageIndex(0);
    }
    
    addLog(`이미지 ${index + 1} 삭제됨`, 'warning');
    setStatus(`이미지 ${index + 1}이(가) 삭제되었습니다`);
  };

  const updateImageSettings = (key, value) => {
    const updatedImages = [...images];
    updatedImages[currentImageIndex][key] = value;
    setImages(updatedImages);
  };

  const getCurrentImageSize = () => {
    if (images.length > 0 && images[currentImageIndex]) {
      return {
        width: images[currentImageIndex].img.width,
        height: images[currentImageIndex].img.height
      };
    }
    return { width: 2000, height: 2000 };
  };

  const hasImageIssues = (imageIndex) => {
    const result = allResults[imageIndex];
    if (!result || !result.answers) return false;
    
    const answers = Object.values(result.answers);
    const hasDuplicate = answers.some(answer => answer && answer.includes('/'));
    const hasEmpty = answers.some(answer => answer === '');
    
    return hasDuplicate || hasEmpty;
  };

  const updateAnswer = (label, value) => {
    if (!allResults[currentImageIndex]) return;
    
    console.log('🔴 ==========================================');
    console.log('🔴 [updateAnswer] 시작 - 토글 변경 감지');
    console.log('🔴 변경 전 전체 결과:', allResults);
    console.log('🔴 [updateAnswer] 답안 변경:', {      label,
      oldValue: allResults[currentImageIndex].answers[label],
      newValue: value,
      currentImageIndex
    });
    
    const newResults = [...allResults];
    newResults[currentImageIndex] = {
      ...newResults[currentImageIndex],
      answers: {
        ...newResults[currentImageIndex].answers,
        [label]: value
      }
    };
    
    // 수험번호나 생년월일이 변경된 경우 다시 계산
    console.log('🔴 재계산 전 answers:', newResults[currentImageIndex].answers);
    const updatedStudentInfo = getStudentInfo(newResults[currentImageIndex]);
    
    console.log('🔴 [updateAnswer] 학생정보 재계산:', {
      이전수험번호: newResults[currentImageIndex].studentId,
      새수험번호: updatedStudentInfo.studentId,
      이전생년월일: newResults[currentImageIndex].birthDate,
      새생년월일: updatedStudentInfo.birthDate
    });
    
    newResults[currentImageIndex].studentId = updatedStudentInfo.studentId;
    newResults[currentImageIndex].birthDate = updatedStudentInfo.birthDate;
    setAllResults(newResults);
    
       
    const currentBoxes = imageBoxes[currentImageIndex];
    if (currentBoxes && currentBoxes.length > 0) {
      const choices = value.split('/').filter(v => v);
      const newBoxes = currentBoxes.map(box => {
        if (box.displayLabel === label) {
          return {
            ...box,
            checked: choices.includes(box.choice.toString())
          };
        }
        return box;
      });
      
      const newImageBoxes = [...imageBoxes];
      newImageBoxes[currentImageIndex] = newBoxes;
      setImageBoxes(newImageBoxes);
    }
    
    addLog(`답안 수정: ${label} → ${value || '(빈값)'}`, 'info');
    setStatus(`답안 수정: ${label} → ${value || '(빈값)'}`);
    onDataModified?.(); // 🆕 추가
  };

  const toggleImageSelection = (index) => {
    if (selectedImages.includes(index)) {
      setSelectedImages(selectedImages.filter(i => i !== index));
    } else {
      setSelectedImages([...selectedImages, index]);
    }
  };

  const currentImage = images[currentImageIndex];
  const currentResult = allResults[currentImageIndex];
  const displayRegions = getCurrentRegions();
  const imageSize = getCurrentImageSize();

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-[1800px] mx-auto">
        <h1 className="text-3xl font-bold text-gray-800 mb-4">OMR 대량 채점 시스템 V2.4</h1>
        
        <div className="bg-white rounded-lg shadow p-4 mb-3">
  <h3 className="font-bold text-sm mb-3">시험 정보</h3>
  
  <div className="grid grid-cols-4 gap-3 mb-4">  {/* 3 → 4로 변경 */}
    <div>
      <label className="block text-xs mb-1">시험명</label>
      <input
        type="text"
        value={examInfo.examName}
        onChange={(e) => setExamInfo({ ...examInfo, examName: e.target.value })}
        placeholder="예: 2025학년도 모의고사"
        className="w-full border rounded px-2 py-1 text-sm"
      />
    </div>
    <div>
      <label className="block text-xs mb-1">시험유형</label>
      <input
        type="text"
        value={examInfo.examType}
        onChange={(e) => setExamInfo({ ...examInfo, examType: e.target.value })}
        placeholder="예: 중간고사"
        className="w-full border rounded px-2 py-1 text-sm"
      />
    </div>
    {/* 🆕 시험일시 입력 추가 */}
    <div>
  <label className="block text-xs mb-1">시험일자</label>  {/* 일시 → 일자 */}
  <input
    type="date"  // ← 날짜만
    value={examInfo.examDate}
    onChange={(e) => setExamInfo({ ...examInfo, examDate: e.target.value })}
    className="w-full border rounded px-2 py-1 text-sm"
  />
</div>
    <div>
      <label className="block text-xs mb-1">시험과목 (쉼표로 구분)</label>
      <input
        type="text"
        value={examInfo.examSubjects.join(', ')}
        onChange={(e) => {
          const subjects = e.target.value.split(',').map(s => s.trim());
          const duplicates = subjects.filter((item, index) => subjects.indexOf(item) !== index && item);
          
          if (duplicates.length > 0) {
            alert(`중복된 과목이 있습니다: ${duplicates.join(', ')}`);
            return;
          }
          
          setExamInfo({ ...examInfo, examSubjects: subjects });
        }}
        placeholder="예: 국어, 영어, 행정학, 경제학"
        className="w-full border rounded px-2 py-1 text-sm"
      />
      <span className="text-xs text-blue-600 mt-1 block">
        → {examInfo.examSubjects.filter(s => s).length}개 과목 등록됨
      </span>
    </div>
  </div>

  {/* 과목코드 매핑만 */}
  <div className="border-t pt-3">
    <div className="flex items-center justify-between mb-2">
      <label className="font-bold text-xs">과목코드 매핑 (선택사항)</label>
      <button
        onClick={addSubjectCode}
        className="px-2 py-1 bg-blue-500 text-white rounded text-xs hover:bg-blue-600"
      >
        + 코드 추가
      </button>
    </div>
    
    {Object.keys(examInfo.subjectCodeMapping).length === 0 ? (
      <p className="text-xs text-gray-500 italic">
        과목코드가 필요한 시험의 경우 추가하세요 (예: 9급 공무원 - A1→행정학, A2→경제학)
      </p>
    ) : (
      <div className="space-y-2 max-h-32 overflow-y-auto">
        {Object.entries(examInfo.subjectCodeMapping).map(([code, subject]) => (
          <div key={code} className="flex gap-2 items-center">
            <input
              type="text"
              value={code}
              onChange={(e) => updateSubjectCodeMapping(e.target.value, code, subject)}
              placeholder="A1"
              className="w-20 border rounded px-2 py-1 text-xs"
            />
            <span className="text-gray-400">→</span>
            <input
              type="text"
              value={subject}
              onChange={(e) => updateSubjectCodeMapping(code, code, e.target.value)}
              placeholder="행정학"
              className="flex-1 border rounded px-2 py-1 text-xs"
            />
            <button
              onClick={() => deleteSubjectCode(code)}
              className="px-2 py-1 bg-red-500 text-white rounded text-xs hover:bg-red-600"
            >
              삭제
            </button>
          </div>
        ))}
      </div>
    )}
  </div>
</div>
        
        <div className="bg-white rounded-lg shadow p-4 mb-3">
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 cursor-pointer">
              <Upload size={18} />
              이미지 업로드
              <input type="file" accept="image/*" multiple onChange={handleImagesUpload} className="hidden" />
            </label>
            
            <label className="flex items-center gap-2 px-4 py-2 bg-cyan-500 text-white rounded hover:bg-cyan-600 cursor-pointer">
              <Plus size={18} />
              추가 이미지 업로드
              <input type="file" accept="image/*" multiple onChange={handleAdditionalImagesUpload} className="hidden" />
            </label>
            {/*
            <button 
              onClick={() => setShowPreview(!showPreview)}
              disabled={imageBoxes[currentImageIndex]?.length > 0}
              className={`flex items-center gap-2 px-4 py-2 rounded ${
                showPreview ? 'bg-green-500 text-white' : 'bg-gray-200'
              } disabled:bg-gray-300`}
            >
              미리보기 {showPreview ? 'ON' : 'OFF'}
            </button>

            <button 
              onClick={confirmRegions}
              disabled={!showPreview}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-300"
            >
              ✓ 영역 확정
            </button>
           */}
            {/* ⭐ 주요 기능 버튼들 - 가장 자주 사용 */}
<div className="flex items-center gap-3 px-4 py-2 bg-blue-50 border-2 border-blue-400 rounded-lg">
  <span className="text-sm font-bold text-blue-700">⭐ 주요 기능</span>
  
  <button 
    onClick={recognizeOMR}
    disabled={images.length === 0}
    className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 font-bold shadow-lg transform hover:scale-105 transition"
  >
    <Play size={20} />
    현재 인식
  </button>
  
  <button 
    onClick={recognizeAll}
    disabled={images.length === 0}
    className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-300 font-bold shadow-lg transform hover:scale-105 transition"
  >
    <Play size={20} />
    전체 인식
  </button>
  
<div className="relative">
  {!isConfirmed && (
    <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-yellow-400 text-gray-900 px-3 py-1 rounded-lg shadow-lg whitespace-nowrap text-sm font-bold animate-bounce">
      ⚠️ 결과확정이 필요합니다
    </div>
  )}
  <button 
    onClick={() => {
      if (allResults.length === 0) {
        window.alert('먼저 OMR 인식을 실행하세요');
        return;
      }
      
      if (onScanComplete) {
        onScanComplete({
          results: allResults,
          examInfo: examInfo,
          regions: regions
        });
        
        // 🆕 결과확정 플래그 초기화
        setLastConfirmedResultCount(allResults.length);
        
        addLog('결과 확정 완료 - 성적 채점 탭으로 데이터 전송', 'success');
        window.alert('결과가 확정되었습니다!\n성적 채점 탭으로 이동하세요.');
      }
    }}
    disabled={allResults.length === 0}
    className={`flex items-center gap-2 px-6 py-3 ${
      !isConfirmed 
        ? 'bg-gradient-to-r from-yellow-500 to-green-600 animate-pulse' 
        : 'bg-green-600'
    } text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300 font-bold shadow-lg transform hover:scale-105 transition`}
  >
    <Save size={20} />
    결과 확정
  </button>
</div>
</div> 
            <div className="w-px bg-gray-300 mx-1"></div>
            
            <button 
              onClick={saveTemplate}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded hover:bg-indigo-600"
            >
              <Save size={18} />
              템플릿 저장
            </button>
            
            <label className="flex items-center gap-2 px-4 py-2 bg-teal-500 text-white rounded hover:bg-teal-600 cursor-pointer">
              <FolderOpen size={18} />
              템플릿 불러오기
              <input type="file" accept=".json" onChange={loadTemplate} className="hidden" />
            </label>

            <button 
              onClick={saveSession}
              disabled={images.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:bg-gray-300"
            >
              <Archive size={18} />
              세션 저장
            </button>
            
            <label className="flex items-center gap-2 px-4 py-2 bg-lime-600 text-white rounded hover:bg-lime-700 cursor-pointer">
              <FolderOpen size={18} />
              세션 불러오기
              <input type="file" accept=".json" onChange={loadSession} className="hidden" />
            </label>
            
            <button 
              onClick={saveCSV}
              disabled={allResults.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-gray-700 text-white rounded hover:bg-gray-800 disabled:bg-gray-300"
            >
              <Download size={18} />
              결과 저장 (CSV)
            </button>

            <button 
              onClick={() => saveResultImage(currentImageIndex)}
              disabled={!allResults[currentImageIndex]}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:bg-gray-300"
            >
              <FileImage size={18} />
              현재 이미지 저장
            </button>

            <button 
              onClick={saveSelectedImages}
              disabled={selectedImages.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-violet-600 text-white rounded hover:bg-violet-700 disabled:bg-gray-300"
            >
              <FileImage size={18} />
              선택 이미지 저장 ({selectedImages.length})
            </button>

            <button 
              onClick={saveAllResultImages}
              disabled={allResults.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-pink-600 text-white rounded hover:bg-pink-700 disabled:bg-gray-300"
            >
              <FileImage size={18} />
              전체 이미지 저장
            </button>
          </div>
        </div>

        <div className="bg-blue-50 border-l-4 border-blue-500 p-3 mb-3">
          <p className="text-blue-700 text-sm font-medium">{status}</p>
        </div>

        {images.length > 0 && (
          <div className="bg-white rounded-lg shadow p-3 mb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">{currentImageIndex + 1} / {images.length}</span>
                <span className="text-xs text-gray-600">{currentImage?.name}</span>
                <span className="text-xs text-gray-500">({imageSize.width} x {imageSize.height}px)</span>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isCurrentImageIndividual()}
                  onChange={toggleCurrentImageIndividual}
                  className="rounded"
                />
                <span>이 이미지만 개별 설정</span>
              </label>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {images.map((img, idx) => {
                const hasIssues = hasImageIssues(idx);
                const isCurrentImg = idx === currentImageIndex;
                const isSelected = selectedImages.includes(idx);
                
                return (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    <button
                      onClick={() => setCurrentImageIndex(idx)}
                      className={`px-3 py-1 rounded text-sm whitespace-nowrap ${
                        hasIssues
                          ? isCurrentImg
                            ? 'bg-red-600 text-white font-bold'
                            : 'bg-red-500 text-white hover:bg-red-600'
                          : isCurrentImg 
                            ? 'bg-blue-500 text-white' 
                            : 'bg-gray-200 hover:bg-gray-300'
                      }`}
                    >
                      {hasIssues && '⚠️ '}
                      {idx + 1}
                    </button>
                    <div className="flex gap-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleImageSelection(idx)}
                        className="rounded"
                        title="이미지 선택"
                      />
                      <button
                        onClick={() => deleteImage(idx)}
                        className="text-red-600 hover:bg-red-100 rounded p-1"
                        title="이미지 삭제"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-4">
          <div className="lg:col-span-2 bg-white rounded-lg shadow p-4">
            <h2 className="font-bold text-lg mb-3">
              OMR 미리보기
              <span className="text-xs font-normal text-gray-500 ml-2">
                💡 Shift + 드래그로 영역 이동 | 클릭으로 박스 토글
              </span>
            </h2>
            {images.length > 0 || showPreview ? (
              <div>
                <div className="overflow-auto border-2 rounded bg-gray-100 relative" style={{ maxHeight: '600px' }}>
                  <canvas 
                    ref={canvasRef} 
                    className={`w-full ${
                      isSelectingFirstBox ? 'cursor-crosshair' : 
                      isMovingRegion ? 'cursor-move' : 
                      'cursor-pointer'
                    }`}
                    onClick={handleCanvasClick}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={() => {
                      setMagnifierPos(null);
                      if (isMovingRegion) {
                        setIsMovingRegion(false);
                        setMovingRegionId(null);
                        setMoveStart(null);
                        setCurrentMoveOffset({ x: 0, y: 0 });
                        setStatus('영역 이동 취소됨');
                      }
                    }}
                  />
                  
                  {isSelectingFirstBox && magnifierPos && currentImage && (
                    <div 
                      className="absolute pointer-events-none border-4 border-blue-500 rounded-full overflow-hidden shadow-2xl"
                      style={{
                        left: magnifierPos.clientX + 20,
                        top: magnifierPos.clientY + 20,
                        width: '200px',
                        height: '200px',
                        zIndex: 1000
                      }}
                    >
                      <div
                        style={{
                          width: '600px',
                          height: '600px',
                          backgroundImage: `url(${currentImage.src})`,
                          backgroundSize: `${currentImage.img.width * 3}px ${currentImage.img.height * 3}px`,
                          backgroundPosition: `-${magnifierPos.imgX * 3 - 100}px -${magnifierPos.imgY * 3 - 100}px`,
                          filter: `brightness(${currentImage.brightness}%) contrast(${currentImage.contrast}%)`
                        }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-1 h-8 bg-red-500 opacity-70"></div>
                        <div className="w-8 h-1 bg-red-500 opacity-70 absolute"></div>
                      </div>
                    </div>
                  )}
                </div>

                {images.length > 0 && (
                  <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t">
                    <div>
                      <label className="block text-xs font-medium mb-1">밝기: {currentImage.brightness}%</label>
                      <input
                        type="range"
                        min="50"
                        max="150"
                        value={currentImage.brightness}
                        onChange={(e) => updateImageSettings('brightness', Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-xs font-medium mb-1">대비: {currentImage.contrast}%</label>
                      <input
                        type="range"
                        min="50"
                        max="200"
                        value={currentImage.contrast}
                        onChange={(e) => updateImageSettings('contrast', Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-xs font-medium mb-1">민감도 (전역): {threshold}%</label>
                      <input
                        type="range"
                        min="10"
                        max="50"
                        value={threshold}
                        onChange={(e) => {
  const newValue = Number(e.target.value);
  setThreshold(newValue);
  
  // 모든 영역에 적용 (개별 이미지 설정 제외)
  const updatedRegions = regions.map(region => ({
    ...region,
    threshold: newValue
  }));
  setRegions(updatedRegions);
  
  // 개별 이미지 설정들도 업데이트
  const updatedIndividualRegions = individualRegions.map((imgRegions, imgIdx) => {
    if (!imageIndividualSettings[imgIdx]) {
      // 개별 설정이 아니면 업데이트하지 않음
      return imgRegions;
    }
    // 개별 설정인 경우 그대로 유지
    return imgRegions;
  });
  setIndividualRegions(updatedIndividualRegions);
  
  addLog(`전역 민감도 변경: ${newValue}% → 모든 영역에 적용`, 'info');
}}
                        className="w-full"
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        * 영역별 민감도가 우선
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="border-2 border-dashed rounded-lg h-96 flex items-center justify-center bg-gray-50">
                <div className="text-center text-gray-400">
                  <Upload size={64} className="mx-auto mb-3 opacity-50" />
                  <p className="text-lg">이미지를 업로드하세요</p>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">영역 설정</h2>
              <button 
                onClick={addRegion}
                className="flex items-center gap-1 px-3 py-1.5 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
              >
                <Plus size={16} />
                추가
              </button>
            </div>

            <div className="mb-4 relative region-dropdown-container">
              <label className="block text-xs font-bold mb-2">영역 선택</label>
              
<button
  onClick={() => setShowRegionDropdown(!showRegionDropdown)}
  className="w-full border-2 border-blue-400 rounded px-3 py-2 text-sm font-medium bg-white hover:bg-blue-50 flex items-center justify-between"
>
  <span>
    {(() => {
      const region = displayRegions.find(r => r.id === selectedRegionId);
      const index = displayRegions.findIndex(r => r.id === selectedRegionId);
      
      if (!region) return '영역 선택';
      
      if (region.isSubjectCode) {
        const codeRegions = displayRegions.filter(r => r.isSubjectCode);
        const codeIndex = codeRegions.findIndex(r => r.id === region.id);
        return `${index + 1}. 과목코드${codeIndex + 1}`;
      }
      
      return `${index + 1}. ${region.name}`;
    })()}
  </span>
  <ChevronDown size={18} className={showRegionDropdown ? 'rotate-180' : ''} />
</button>

{showRegionDropdown && (
  <div className="absolute z-50 mt-1 left-0 right-0 bg-white border-2 border-blue-400 rounded shadow-lg max-h-64 overflow-y-auto">
    {displayRegions.map((region, index) => (
      <div
        key={region.id}
        draggable
        onDragStart={(e) => handleRegionDragStart(e, index)}
        onDragOver={(e) => handleRegionDragOver(e, index)}
        onDrop={(e) => handleRegionDrop(e, index)}
        onDragEnd={handleRegionDragEnd}
        className={`px-3 py-2 cursor-move hover:bg-blue-50 flex items-center gap-2 ${
          region.id === selectedRegionId ? 'bg-blue-100 font-bold' : ''
        }`}
        onClick={() => {
          setSelectedRegionId(region.id);
          setShowRegionDropdown(false);
        }}
      >
        <GripVertical size={16} className="text-gray-400" />
        <span className="text-sm flex-1">
          {index + 1}. {region.isSubjectCode ? 
            (() => {
              const codeRegions = displayRegions.filter(r => r.isSubjectCode);
              const codeIndex = codeRegions.findIndex(r => r.id === region.id);
              return `과목코드${codeIndex + 1}`;
            })()
            : region.name
          }
        </span>
      </div>
    ))}
  </div>
)}
            </div>

            <div className="overflow-y-auto" style={{ maxHeight: '600px' }}>
              {(() => {
                const region = displayRegions.find(r => r.id === selectedRegionId);
                if (!region) return null;

                return (
                  <div className="border-2 rounded-lg p-3 border-blue-400 bg-blue-50">
                    <div className="flex items-center justify-between mb-3">
<input
  type="radio"
  name={`region-type-${region.id}`}
  checked={region.isSubjectCode && !region.isSubject && !region.isStudentId && !region.isBirthDate}
  onChange={() => {
    const currentRegionSet = getCurrentRegions();
    const subjectCodeCount = currentRegionSet.filter(r => r.isSubjectCode && r.id !== region.id).length;
    const newName = `과목코드${subjectCodeCount + 1}`;
    
    console.log('과목코드 선택:', {
      regionId: region.id,
      oldName: region.name,
      newName: newName,
      subjectCodeCount: subjectCodeCount
    });
    
    updateRegion(region.id, { 
      isSubject: false, 
      isSubjectCode: true, 
      isStudentId: false, 
      isBirthDate: false,
      name: newName,
      type: 'vertical'
    });
    
    // 업데이트 확인
    setTimeout(() => {
      const updated = getCurrentRegions().find(r => r.id === region.id);
      console.log('업데이트 후:', updated);
    }, 100);
  }}
/>
                      <div className="flex gap-1 ml-2">
                        <button
                          onClick={() => duplicateRegion(region.id)}
                          className="p-1.5 hover:bg-blue-200 rounded"
                          title="복제 (X+300)"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          onClick={() => deleteRegion(region.id)}
                          className="p-1.5 hover:bg-red-200 rounded text-red-600"
                          title="삭제"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

{/* 영역 이름 입력 */}
<div className="mb-3">
  <label className="block text-xs font-bold mb-1">영역 이름</label>
  <input 
    type="text"
    value={displayRegions.find(r => r.id === selectedRegionId)?.name || ''}
    onChange={(e) => {
      updateRegion(selectedRegionId, { name: e.target.value });
    }}
    placeholder="예: 국어1, 영어1, 수학"
    className="w-full px-3 py-2 border-2 border-gray-300 rounded text-sm"
  />
  <p className="text-xs text-gray-500 mt-1">
    💡 같은 과목을 여러 영역으로 나눈 경우 과목명+숫자로 입력하세요 (예: 국어1, 국어2, 국어3)
  </p>
</div>

<div className="mb-3 p-2 bg-gray-50 border border-gray-200 rounded">
  <label className="block text-xs font-bold mb-2">영역 유형 (택1)</label>
  
{/* ① 일반 과목 */}
<label className="flex items-center gap-2 mb-2 cursor-pointer">
  <input
    type="radio"
    name={`region-type-${region.id}`}
    checked={region.isSubject === true}
    onChange={() => updateRegion(region.id, { 
      isSubject: true, 
      isSubjectCode: false, 
      isStudentId: false, 
      isBirthDate: false
    })}
  />
  <span className="text-sm font-medium">📚 일반 과목</span>
</label>
  
{region.isSubject && !region.isSubjectCode && !region.isStudentId && !region.isBirthDate && (
  <div className="ml-6 mb-2">
    <select
      value={region.subjectName || ''}
      onChange={(e) => updateRegion(region.id, { subjectName: e.target.value })}
      className="w-full border rounded px-2 py-1 text-sm"
    >
      <option value="">-- 과목 선택 --</option>
      
      {(() => {
        const currentRegionSet = getCurrentRegions();
        const codeRegions = currentRegionSet.filter(r => r.isSubjectCode);
        
        return (
          <>
            {codeRegions.length > 0 && (
              <>
                {codeRegions.map((r, idx) => (
  <option key={r.id} value={`[과목코드${idx + 1}]`}>
    [과목코드${idx + 1}]
  </option>
))}
                <option disabled>──────────</option>
              </>
            )}
          </>
        );
      })()}
      
      {examInfo.examSubjects.filter(s => s).map(subject => (
        <option key={subject} value={subject}>{subject}</option>
      ))}
    </select>
    
    {examInfo.examSubjects.filter(s => s).length === 0 && (
      <p className="text-xs text-red-600 mt-1">⚠️ 위에서 시험과목을 먼저 입력하세요</p>
    )}
  </div>
)}
  
  {/* ② 과목코드 */}
<label className="flex items-center gap-2 mb-2 cursor-pointer">
  <input
    type="radio"
    name={`region-type-${region.id}`}
    checked={region.isSubjectCode === true}
    onChange={() => {
      const currentRegionSet = getCurrentRegions();
      const subjectCodeCount = currentRegionSet.filter(r => r.isSubjectCode && r.id !== region.id).length;
      
      updateRegion(region.id, { 
        isSubject: false, 
        isSubjectCode: true, 
        isStudentId: false, 
        isBirthDate: false,
        type: 'vertical'
      });
    }}
  />
  <span className="text-sm font-medium">🔢 과목코드 (학생 마킹 감지)</span>
</label>
  
  {region.isSubjectCode && !region.isSubject && !region.isStudentId && !region.isBirthDate && (
    <div className="ml-6 mb-2">
      <p className="text-xs text-blue-600">
        💡 학생이 OMR에 마킹한 코드를 읽어 과목을 자동 매칭합니다
      </p>
      {Object.keys(examInfo.subjectCodeMapping).length === 0 && (
        <p className="text-xs text-red-600 mt-1">⚠️ 위에서 과목코드 매핑을 먼저 설정하세요</p>
      )}
    </div>
  )}
  
  {/* ③ 수험번호 */}
<label className="flex items-center gap-2 mb-2 cursor-pointer">
  <input
    type="radio"
    name={`region-type-${region.id}`}
    checked={region.isStudentId === true}
    onChange={() => updateRegion(region.id, { 
      isSubject: false, 
      isSubjectCode: false, 
      isStudentId: true, 
      isBirthDate: false,
      type: 'vertical'
    })}
  />
  <span className="text-sm font-medium">📝 수험번호</span>
</label>
  
  {/* ④ 생년월일 */}
<label className="flex items-center gap-2 cursor-pointer">
  <input
    type="radio"
    name={`region-type-${region.id}`}
    checked={region.isBirthDate === true}
    onChange={() => updateRegion(region.id, { 
      isSubject: false, 
      isSubjectCode: false, 
      isStudentId: false, 
      isBirthDate: true,
      type: 'vertical'
    })}
  />
  <span className="text-sm font-medium">📅 생년월일</span>
</label>
</div>

                    <div className="mb-3">
                      <label className="block text-xs font-bold mb-2">타입</label>
                      <div className="flex gap-3">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={region.type === "horizontal"}
                            onChange={() => updateRegion(region.id, { type: "horizontal" })}
                          />
                          <span className="text-sm">가로</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            checked={region.type === "vertical"}
                            onChange={() => updateRegion(region.id, { type: "vertical" })}
                          />
                          <span className="text-sm">세로</span>
                        </label>
                      </div>
                    </div>

                    <button
                      onClick={() => startSelectingFirstBox(region.id)}
                      disabled={images.length === 0 && !showPreview}
                      className={`w-full mb-3 px-3 py-2 rounded text-sm font-medium ${
                        isSelectingFirstBox && selectingForRegionId === region.id
                          ? 'bg-yellow-500 text-white'
                          : 'bg-purple-500 text-white hover:bg-purple-600 disabled:bg-gray-300'
                      }`}
                    >
                      {isSelectingFirstBox && selectingForRegionId === region.id 
                        ? '📍 박스 선택 중...' 
                        : '🎯 첫 박스 선택'}
                    </button>

                    <div className="mb-3">
                      <label className="block text-xs font-bold mb-1">선택지 범위</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={region.choiceStartValue}
                          onChange={(e) => updateRegion(region.id, { choiceStartValue: e.target.value })}
                          className="border rounded px-2 py-1 text-sm"
                        />
                        <input
                          type="text"
                          value={region.choiceEndValue}
                          onChange={(e) => updateRegion(region.id, { choiceEndValue: e.target.value })}
                          className="border rounded px-2 py-1 text-sm"
                        />
                      </div>
                    </div>

                    {region.type === "horizontal" ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs mb-1">문항 개수</label>
                            <input
                              type="number"
                              value={region.questionCount}
                              onChange={(e) => updateRegion(region.id, { questionCount: parseInt(e.target.value) || 1 })}
                              className="w-full border rounded px-2 py-1 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs mb-1">열 수</label>
                            <input
                              type="number"
                              value={region.columns}
                              onChange={(e) => updateRegion(region.id, { columns: parseInt(e.target.value) || 1 })}
                              className="w-full border rounded px-2 py-1 text-sm"
                            />
                          </div>
                        </div>

                        <details>
                          <summary className="text-xs font-bold cursor-pointer text-blue-700 py-1">
                            ⚙️ 세부 위치 조정
                          </summary>
                          <div className="mt-2 space-y-2 bg-white p-2 rounded border text-xs">
                            <div>
                              <label>X 좌표: {region.firstBoxX.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max={imageSize.width}
                                step="0.1"
                                value={region.firstBoxX}
                                onChange={(e) => updateRegion(region.id, { firstBoxX: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>Y 좌표: {region.firstBoxY.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max={imageSize.height}
                                step="0.1"
                                value={region.firstBoxY}
                                onChange={(e) => updateRegion(region.id, { firstBoxY: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>너비: {region.boxWidth.toFixed(1)}</label>
                              <input
                                type="range"
                                min="10"
                                max="50"
                                step="0.1"
                                value={region.boxWidth}
                                onChange={(e) => updateRegion(region.id, { boxWidth: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>높이: {region.boxHeight.toFixed(1)}</label>
                              <input
                                type="range"
                                min="10"
                                max="50"
                                step="0.1"
                                value={region.boxHeight}
                                onChange={(e) => updateRegion(region.id, { boxHeight: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>가로 간격: {region.horizontalGap.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max="50"
                                step="0.1"
                                value={region.horizontalGap}
                                onChange={(e) => updateRegion(region.id, { horizontalGap: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>세로 간격: {region.verticalGap.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max="50"
                                step="0.1"
                                value={region.verticalGap}
                                onChange={(e) => updateRegion(region.id, { verticalGap: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div className="pt-2 border-t">
                              <label className="font-bold text-purple-700">영역 민감도: {region.threshold}%</label>
                              <input
                                type="range"
                                min="10"
                                max="50"
                                step="1"
                                value={region.threshold}
                                onChange={(e) => updateRegion(region.id, { threshold: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                          </div>
                        </details>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-xs mb-1">자릿수</label>
                          <input
                            type="number"
                            value={region.digitsCount}
                            onChange={(e) => updateRegion(region.id, { digitsCount: parseInt(e.target.value) || 1 })}
                            className="w-full border rounded px-2 py-1 text-sm"
                          />
                        </div>

                        <details>
                          <summary className="text-xs font-bold cursor-pointer text-blue-700 py-1">
                            ⚙️ 세부 위치 조정
                          </summary>
                          <div className="mt-2 space-y-2 bg-white p-2 rounded border text-xs">
                            <div>
                              <label>X 좌표: {region.firstBoxX.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max={imageSize.width}
                                step="0.1"
                                value={region.firstBoxX}
                                onChange={(e) => updateRegion(region.id, { firstBoxX: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>Y 좌표: {region.firstBoxY.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max={imageSize.height}
                                step="0.1"
                                value={region.firstBoxY}
                                onChange={(e) => updateRegion(region.id, { firstBoxY: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>너비: {region.boxWidth.toFixed(1)}</label>
                              <input
                                type="range"
                                min="10"
                                max="50"
                                step="0.1"
                                value={region.boxWidth}
                                onChange={(e) => updateRegion(region.id, { boxWidth: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>높이: {region.boxHeight.toFixed(1)}</label>
                              <input
                                type="range"
                                min="10"
                                max="50"
                                step="0.1"
                                value={region.boxHeight}
                                onChange={(e) => updateRegion(region.id, { boxHeight: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>가로 간격: {region.horizontalGap.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max="50"
                                step="0.1"
                                value={region.horizontalGap}
                                onChange={(e) => updateRegion(region.id, { horizontalGap: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label>세로 간격: {region.verticalGap.toFixed(1)}</label>
                              <input
                                type="range"
                                min="0"
                                max="50"
                                step="0.1"
                                value={region.verticalGap}
                                onChange={(e) => updateRegion(region.id, { verticalGap: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                            <div className="pt-2 border-t">
                              <label className="font-bold text-purple-700">영역 민감도: {region.threshold}%</label>
                              <input
                                type="range"
                                min="10"
                                max="50"
                                step="1"
                                value={region.threshold}
                                onChange={(e) => updateRegion(region.id, { threshold: parseFloat(e.target.value) })}
                                className="w-full"
                              />
                            </div>
                          </div>
                        </details>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="font-bold text-lg mb-3">인식 결과</h2>
            <div className="overflow-y-auto" style={{ maxHeight: '700px' }}>
              {currentResult ? (
                <div className="space-y-2">
                  <div className="bg-blue-50 border border-blue-200 rounded p-2 mb-3">
                    <p className="text-xs font-bold text-blue-800">{currentResult.imageName}</p>
                  </div>
                  
                  {(() => {
                    const orderedLabels = [];
                    displayRegions.forEach(region => {
                      if (region.type === "horizontal") {
                        for (let col = 0; col < region.columns; col++) {
                          for (let q = 0; q < region.questionCount; q++) {
                            const questionNum = col * region.questionCount + q + 1;
                            orderedLabels.push(`${region.name}-${questionNum}`);
                          }
                        }
                      } else {
                        for (let digit = 0; digit < region.digitsCount; digit++) {
                          orderedLabels.push(`${region.name}-${digit + 1}`);
                        }
                      }
                    });
                    
                    const errorLabels = getErrorLabels(currentImageIndex);
                    const sortedLabels = [...orderedLabels].sort((a, b) => {
                      const aHasError = errorLabels.includes(a);
                      const bHasError = errorLabels.includes(b);
                      if (aHasError && !bHasError) return -1;
                      if (!aHasError && bHasError) return 1;
                      return orderedLabels.indexOf(a) - orderedLabels.indexOf(b);
                    });
                    
                    return sortedLabels.map(label => {
                      const answer = currentResult.answers[label] || '';
                      const isError = errorLabels.includes(label);
                      return (
                        <div 
                          key={label} 
                          className={`border rounded p-2 text-sm ${
                            isError
                              ? 'border-yellow-400 bg-yellow-50'
                              : answer === ''
                              ? 'border-gray-300 bg-gray-50'
                              : 'border-green-200 bg-green-50'
                          }`}
                        >
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-bold text-gray-700 text-xs whitespace-nowrap">
                              {isError && '⚠️ '}
                              {label}
                            </span>
                            <input
                              type="text"
                              value={answer}
                              onChange={(e) => updateAnswer(label, e.target.value)}
                              className="flex-1 px-2 py-1 border rounded text-xs font-medium bg-white"
                              placeholder="미체크"
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              ) : (
                <div className="text-center text-gray-400 py-16">
                  <p className="text-sm">인식 결과가 없습니다</p>
                  <p className="text-xs mt-2">영역 확정 후 인식을 실행하세요</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="font-bold text-lg mb-3">작업 로그</h2>
          <div 
            ref={logContainerRef}
            className="bg-gray-50 rounded border p-3 overflow-y-auto font-mono text-xs"
            style={{ maxHeight: '200px' }}
          >
            {activityLogs.length === 0 ? (
              <p className="text-gray-400 text-center py-4">작업 로그가 없습니다</p>
            ) : (
              activityLogs.map((log, idx) => (
                <div 
                  key={idx} 
                  className={`mb-1 ${
                    log.type === 'error' ? 'text-red-600' :
                    log.type === 'warning' ? 'text-yellow-600' :
                    log.type === 'success' ? 'text-green-600' :
                    'text-gray-600'
                  }`}
                >
                  <span className="text-gray-400">[{log.timestamp}]</span> {log.message}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}