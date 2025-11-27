import React, { useState } from 'react';
import { FileCheck, Settings, GraduationCap } from 'lucide-react';
import OMRSettings from './OMRSettings';
import OMRScanner from './OMRScanner';
import OMRGrading from './OMRGrading';
import './App.css';

function App() {
  const [activeTab, setActiveTab] = useState('settings');
  const [examSettings, setExamSettings] = useState(null);
  const [scanResults, setScanResults] = useState([]);

  const tabs = [
    { id: 'settings', name: 'OMR 설정', icon: Settings },
    { id: 'scan', name: 'OMR 스캔', icon: FileCheck },
    { id: 'grading', name: '채점 및 성적표', icon: GraduationCap },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                <GraduationCap className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">OMR 채점 시스템</h1>
                <p className="text-xs text-gray-500">Beta v0.1.0</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* 탭 메뉴 */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4">
          <nav className="flex space-x-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    flex items-center gap-2 px-6 py-3 font-medium text-sm
                    border-b-2 transition-colors
                    ${activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <Icon className="w-4 h-4" />
                  {tab.name}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

{/* 컨텐츠 */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div style={{ display: activeTab === 'settings' ? 'block' : 'none' }}>
          <OMRSettings 
            isActive={activeTab === 'settings'}
            onSettingsSaved={setExamSettings}
          />
        </div>
        
        <div style={{ display: activeTab === 'scan' ? 'block' : 'none' }}>
          <OMRScanner 
            isActive={activeTab === 'scan'}
            examSettings={examSettings}
            onScanComplete={setScanResults}
          />
        </div>
        
        <div style={{ display: activeTab === 'grading' ? 'block' : 'none' }}>
          <OMRGrading 
            isActive={activeTab === 'grading'}
            scannedData={scanResults}
          />
        </div>
      </main>
    </div>
  );
}

export default App;