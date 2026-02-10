'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument, getDocuments, deleteDocuments, SUPPORTED_FILE_TYPES } from '@/lib/ragKnowledgeBase'
import { FiSend, FiUpload, FiTrash2, FiFileText, FiSearch, FiAlertCircle, FiInfo, FiCheck, FiChevronDown, FiChevronUp, FiX } from 'react-icons/fi'
import { AiOutlineLoading3Quarters } from 'react-icons/ai'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

const RAG_ID = '698aca1560cd1fd2d988df43'
const DOCUMENT_QA_AGENT_ID = '698aca328c5781e8ab1d7c57'
const SENTIMENT_AGENT_ID = '698aca468c5781e8ab1d7c58'

// -- TypeScript Interfaces --

interface QAResultData {
  answer?: string
  confidence?: string
  sources?: string
  found_in_documents?: boolean
}

interface SentimentEmotions {
  joy?: number
  sadness?: number
  anger?: number
  fear?: number
  surprise?: number
  trust?: number
}

interface SentimentData {
  overall_sentiment?: string
  confidence?: number
  polarity_score?: number
  emotions?: SentimentEmotions
  subjectivity?: number
  key_phrases?: string[]
  tone?: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  sentiment?: SentimentData | null
  timestamp: string
}

interface UploadedFile {
  name: string
  size: number
  status: 'uploading' | 'success' | 'error'
  message?: string
}

// -- Theme --

const THEME_VARS = {
  '--background': '222 47% 6%',
  '--foreground': '210 40% 96%',
  '--card': '222 47% 10%',
  '--card-foreground': '210 40% 96%',
  '--popover': '222 47% 10%',
  '--popover-foreground': '210 40% 96%',
  '--primary': '225 73% 57%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '217 33% 17%',
  '--secondary-foreground': '210 40% 96%',
  '--muted': '217 33% 17%',
  '--muted-foreground': '215 20% 55%',
  '--accent': '217 33% 22%',
  '--accent-foreground': '210 40% 96%',
  '--destructive': '0 63% 51%',
  '--destructive-foreground': '0 0% 100%',
  '--border': '217 33% 20%',
  '--input': '217 33% 20%',
  '--ring': '225 73% 57%',
  '--radius': '0.625rem',
} as React.CSSProperties

// -- Sample Data --

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'What are the main benefits of the new employee onboarding program described in the HR policy document?',
    timestamp: '10:30 AM',
  },
  {
    id: 'sample-2',
    role: 'assistant',
    content: 'Based on the HR policy document, the new employee onboarding program offers several key benefits:\n\n1. **Structured 90-day integration plan** - New hires follow a carefully designed program that gradually introduces them to team processes, tools, and company culture.\n\n2. **Mentorship pairing** - Each new employee is paired with an experienced team member who provides guidance and support during their first quarter.\n\n3. **Reduced time-to-productivity** - The program has been shown to reduce the average time to full productivity by 40%, from 6 months to approximately 3.5 months.\n\n4. **Higher retention rates** - Employees who complete the full onboarding program show a 25% higher retention rate after their first year.\n\n5. **Cross-departmental exposure** - The program includes rotational sessions across departments, giving new hires a holistic understanding of the organization.',
    timestamp: '10:31 AM',
    sentiment: {
      overall_sentiment: 'positive',
      confidence: 0.92,
      polarity_score: 0.78,
      emotions: {
        joy: 0.7,
        sadness: 0.0,
        anger: 0.0,
        fear: 0.0,
        surprise: 0.15,
        trust: 0.85,
      },
      subjectivity: 0.45,
      key_phrases: ['structured integration plan', 'mentorship pairing', 'reduced time-to-productivity', 'higher retention rates', 'cross-departmental exposure'],
      tone: 'analytical',
    },
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'Are there any known issues or complaints about the current onboarding process?',
    timestamp: '10:33 AM',
  },
  {
    id: 'sample-4',
    role: 'assistant',
    content: 'Yes, the internal feedback survey (Q3 2024) highlights several areas of concern:\n\n1. **Information overload in Week 1** - 62% of respondents felt the first week was too dense with mandatory training sessions, leaving little time for hands-on work.\n\n2. **Inconsistent mentor availability** - Some mentors reported difficulty balancing their regular workload with mentoring responsibilities, leading to gaps in support.\n\n3. **Limited remote onboarding support** - Remote employees rated their onboarding experience 1.8 points lower (on a 5-point scale) compared to in-office counterparts.\n\nThe document recommends addressing these through schedule restructuring, dedicated mentor hours, and enhanced virtual collaboration tools.',
    timestamp: '10:34 AM',
    sentiment: {
      overall_sentiment: 'mixed',
      confidence: 0.88,
      polarity_score: -0.15,
      emotions: {
        joy: 0.1,
        sadness: 0.25,
        anger: 0.15,
        fear: 0.1,
        surprise: 0.2,
        trust: 0.4,
      },
      subjectivity: 0.55,
      key_phrases: ['information overload', 'inconsistent mentor availability', 'limited remote support', 'areas of concern', 'schedule restructuring'],
      tone: 'analytical',
    },
  },
]

const SAMPLE_FILES: UploadedFile[] = [
  { name: 'HR_Policy_2024.pdf', size: 2456000, status: 'success' },
  { name: 'Onboarding_Guide.docx', size: 1280000, status: 'success' },
  { name: 'Employee_Handbook.pdf', size: 4120000, status: 'success' },
]

// -- Helper Functions --

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

function getSentimentColor(sentiment?: string): string {
  switch (sentiment) {
    case 'positive': return 'text-emerald-400'
    case 'negative': return 'text-rose-400'
    case 'neutral': return 'text-amber-400'
    case 'mixed': return 'text-violet-400'
    default: return 'text-muted-foreground'
  }
}

function getSentimentBgColor(sentiment?: string): string {
  switch (sentiment) {
    case 'positive': return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
    case 'negative': return 'bg-rose-500/15 text-rose-400 border-rose-500/30'
    case 'neutral': return 'bg-amber-500/15 text-amber-400 border-amber-500/30'
    case 'mixed': return 'bg-violet-500/15 text-violet-400 border-violet-500/30'
    default: return 'bg-muted text-muted-foreground border-border'
  }
}

function getEmotionColor(emotion: string): string {
  switch (emotion) {
    case 'joy': return 'bg-amber-400'
    case 'sadness': return 'bg-blue-400'
    case 'anger': return 'bg-rose-500'
    case 'fear': return 'bg-purple-400'
    case 'surprise': return 'bg-cyan-400'
    case 'trust': return 'bg-emerald-400'
    default: return 'bg-muted-foreground'
  }
}

function getToneLabel(tone?: string): string {
  if (!tone) return 'N/A'
  return tone.charAt(0).toUpperCase() + tone.slice(1)
}

// -- Sub-Components --

function SentimentPanel({ sentiment, isLoading }: { sentiment?: SentimentData | null; isLoading: boolean }) {
  if (isLoading) {
    return (
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            <FiSearch className="h-4 w-4 text-primary" />
            Sentiment Analysis
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-center py-8">
            <AiOutlineLoading3Quarters className="h-6 w-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">Analyzing sentiment...</span>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!sentiment) {
    return (
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            <FiSearch className="h-4 w-4 text-primary" />
            Sentiment Analysis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <FiInfo className="h-8 w-8 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">Sentiment analysis will appear here after each Q&A exchange.</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const overallSentiment = sentiment?.overall_sentiment ?? 'unknown'
  const confidence = sentiment?.confidence ?? 0
  const polarityScore = sentiment?.polarity_score ?? 0
  const subjectivity = sentiment?.subjectivity ?? 0
  const emotions = sentiment?.emotions
  const keyPhrases = Array.isArray(sentiment?.key_phrases) ? sentiment.key_phrases : []
  const tone = sentiment?.tone

  const polarityPercent = ((polarityScore + 1) / 2) * 100

  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
          <FiSearch className="h-4 w-4 text-primary" />
          Sentiment Analysis
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Overall Sentiment */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Overall</span>
          <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${getSentimentBgColor(overallSentiment)}`}>
            {overallSentiment.toUpperCase()}
          </span>
        </div>

        <Separator className="bg-border" />

        {/* Confidence */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Confidence</span>
            <span className="text-xs font-medium text-foreground">{(confidence * 100).toFixed(0)}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${confidence * 100}%` }} />
          </div>
        </div>

        {/* Polarity */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Polarity</span>
            <span className="text-xs font-medium text-foreground">{polarityScore > 0 ? '+' : ''}{polarityScore.toFixed(2)}</span>
          </div>
          <div className="relative h-2 w-full rounded-full bg-secondary overflow-hidden">
            <div className="absolute top-0 left-1/2 w-0.5 h-full bg-muted-foreground/40 z-10" />
            <div className={`h-full rounded-full transition-all duration-500 ${polarityScore >= 0 ? 'bg-emerald-400' : 'bg-rose-400'}`} style={{ width: `${polarityPercent}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>-1.0</span>
            <span>0</span>
            <span>+1.0</span>
          </div>
        </div>

        {/* Subjectivity */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Subjectivity</span>
            <span className="text-xs font-medium text-foreground">{(subjectivity * 100).toFixed(0)}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
            <div className="h-full rounded-full bg-cyan-400 transition-all duration-500" style={{ width: `${subjectivity * 100}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>Objective</span>
            <span>Subjective</span>
          </div>
        </div>

        <Separator className="bg-border" />

        {/* Emotions */}
        {emotions && (
          <div className="space-y-2.5">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Emotions</span>
            {Object.entries(emotions).map(([emotion, value]) => {
              const numValue = typeof value === 'number' ? value : 0
              return (
                <div key={emotion} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground capitalize">{emotion}</span>
                    <span className="text-xs font-medium text-foreground">{(numValue * 100).toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${getEmotionColor(emotion)}`} style={{ width: `${numValue * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <Separator className="bg-border" />

        {/* Tone */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tone</span>
          <Badge variant="outline" className="text-xs border-border text-foreground">{getToneLabel(tone)}</Badge>
        </div>

        {/* Key Phrases */}
        {keyPhrases.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Key Phrases</span>
            <div className="flex flex-wrap gap-1.5">
              {keyPhrases.map((phrase, idx) => (
                <span key={idx} className="inline-block px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-medium border border-primary/20">
                  {phrase}
                </span>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function DocumentUploadArea({ files, onUpload, onDelete, uploading, uploadStatus }: {
  files: UploadedFile[]
  onUpload: (file: File) => void
  onDelete: (fileName: string) => void
  uploading: boolean
  uploadStatus: string | null
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const droppedFiles = e.dataTransfer.files
    if (droppedFiles.length > 0) {
      onUpload(droppedFiles[0])
    }
  }, [onUpload])

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files
    if (selectedFiles && selectedFiles.length > 0) {
      onUpload(selectedFiles[0])
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [onUpload])

  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
          <FiUpload className="h-4 w-4 text-primary" />
          Document Upload
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Upload PDF, TXT, or DOCX files to build your knowledge base
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Drop Zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed py-6 px-4 cursor-pointer transition-all duration-200 ${isDragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-accent/30'}`}
        >
          <FiUpload className={`h-8 w-8 ${isDragging ? 'text-primary' : 'text-muted-foreground'} transition-colors`} />
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">
              {isDragging ? 'Drop file here' : 'Drag & drop or click to upload'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">PDF, TXT, DOCX supported</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.docx"
            onChange={handleFileSelect}
            className="hidden"
          />
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-card/80 rounded-lg backdrop-blur-sm">
              <AiOutlineLoading3Quarters className="h-5 w-5 animate-spin text-primary mr-2" />
              <span className="text-sm text-foreground">Uploading...</span>
            </div>
          )}
        </div>

        {/* Upload Status */}
        {uploadStatus && (
          <div className={`flex items-center gap-2 px-3 py-2 rounded-md text-xs ${uploadStatus.startsWith('Error') || uploadStatus.startsWith('Unsupported') ? 'bg-destructive/10 text-destructive' : 'bg-emerald-500/10 text-emerald-400'}`}>
            {uploadStatus.startsWith('Error') || uploadStatus.startsWith('Unsupported') ? <FiAlertCircle className="h-3.5 w-3.5 flex-shrink-0" /> : <FiCheck className="h-3.5 w-3.5 flex-shrink-0" />}
            {uploadStatus}
          </div>
        )}

        {/* File List */}
        {files.length > 0 && (
          <div className="space-y-1.5">
            {files.map((file, idx) => (
              <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-md bg-secondary/50 group">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <FiFileText className="h-4 w-4 text-primary flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-foreground truncate">{file.name}</p>
                    <p className="text-[10px] text-muted-foreground">{formatFileSize(file.size)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {file.status === 'uploading' && <AiOutlineLoading3Quarters className="h-3.5 w-3.5 animate-spin text-primary" />}
                  {file.status === 'success' && <FiCheck className="h-3.5 w-3.5 text-emerald-400" />}
                  {file.status === 'error' && <FiAlertCircle className="h-3.5 w-3.5 text-destructive" />}
                  <button onClick={() => onDelete(file.name)} className="p-1 rounded hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100">
                    <FiTrash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ChatInterface({ messages, onSend, isLoading, onSelectMessage }: {
  messages: ChatMessage[]
  onSend: (msg: string) => void
  isLoading: boolean
  onSelectMessage: (msg: ChatMessage) => void
}) {
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isLoading])

  const handleSend = () => {
    if (!input.trim() || isLoading) return
    onSend(input.trim())
    setInput('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <Card className="bg-card border-border flex flex-col h-full">
      <CardHeader className="pb-3 flex-shrink-0">
        <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
          <FiSend className="h-4 w-4 text-primary" />
          Document Q&A
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Ask questions about your uploaded documents
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col min-h-0 p-0">
        {/* Messages Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 pb-3 space-y-4">
          {messages.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <FiFileText className="h-7 w-7 text-primary" />
              </div>
              <p className="text-sm font-medium text-foreground mb-1">Start a conversation</p>
              <p className="text-xs text-muted-foreground max-w-[260px]">Upload documents and ask questions to get AI-powered answers with sentiment analysis.</p>
            </div>
          )}
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed cursor-pointer transition-all duration-150 ${msg.role === 'user' ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-secondary text-secondary-foreground rounded-bl-sm hover:bg-accent'}`}
                onClick={() => msg.role === 'assistant' && onSelectMessage(msg)}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>
                <div className={`text-[10px] mt-1.5 ${msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
                  {msg.timestamp}
                  {msg.role === 'assistant' && msg.sentiment?.overall_sentiment && (
                    <span className={`ml-2 ${getSentimentColor(msg.sentiment.overall_sentiment)}`}>
                      -- {msg.sentiment.overall_sentiment}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-secondary rounded-xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
                <AiOutlineLoading3Quarters className="h-4 w-4 animate-spin text-primary" />
                <span className="text-sm text-muted-foreground">Thinking...</span>
              </div>
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="flex-shrink-0 border-t border-border p-4">
          <div className="flex items-center gap-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your documents..."
              disabled={isLoading}
              className="flex-1 bg-secondary border-border text-foreground placeholder:text-muted-foreground focus:ring-1 focus:ring-ring"
            />
            <Button onClick={handleSend} disabled={isLoading || !input.trim()} size="icon" className="bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0">
              {isLoading ? <AiOutlineLoading3Quarters className="h-4 w-4 animate-spin" /> : <FiSend className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function AgentStatusCard({ activeAgentId }: { activeAgentId: string | null }) {
  const [isExpanded, setIsExpanded] = useState(false)

  const agents = [
    { id: DOCUMENT_QA_AGENT_ID, name: 'Document QA Agent', purpose: 'Answers questions based on uploaded documents' },
    { id: SENTIMENT_AGENT_ID, name: 'Sentiment Analyzer', purpose: 'Analyzes sentiment and emotions in text' },
  ]

  return (
    <Card className="bg-card border-border">
      <button onClick={() => setIsExpanded(!isExpanded)} className="w-full px-4 py-3 flex items-center justify-between text-left">
        <div className="flex items-center gap-2">
          <FiInfo className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">Agent Status</span>
          {activeAgentId && (
            <span className="flex items-center gap-1 text-[10px] text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              Processing
            </span>
          )}
        </div>
        {isExpanded ? <FiChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <FiChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
      </button>
      {isExpanded && (
        <div className="px-4 pb-3 space-y-2">
          {agents.map((agent) => (
            <div key={agent.id} className="flex items-start gap-2 py-1.5">
              <div className={`mt-1 h-2 w-2 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-primary animate-pulse' : 'bg-emerald-400'}`} />
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground">{agent.name}</p>
                <p className="text-[10px] text-muted-foreground">{agent.purpose}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// -- Main Component --

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSentimentLoading, setIsSentimentLoading] = useState(false)
  const [selectedSentiment, setSelectedSentiment] = useState<SentimentData | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [mobileTab, setMobileTab] = useState<'chat' | 'sentiment'>('chat')
  const [msgCounter, setMsgCounter] = useState(0)

  // Load documents on mount
  useEffect(() => {
    const loadDocs = async () => {
      const result = await getDocuments(RAG_ID)
      if (result.success && Array.isArray(result?.documents)) {
        const docs: UploadedFile[] = result.documents.map((d) => ({
          name: d?.fileName ?? 'Unknown',
          size: d?.fileSize ?? 0,
          status: 'success' as const,
        }))
        setUploadedFiles(docs)
      }
    }
    loadDocs()
  }, [])

  // Handle sample data toggle
  useEffect(() => {
    if (sampleDataOn) {
      setMessages(SAMPLE_MESSAGES)
      setUploadedFiles(SAMPLE_FILES)
      if (SAMPLE_MESSAGES.length > 0) {
        const lastAssistant = [...SAMPLE_MESSAGES].reverse().find(m => m.role === 'assistant')
        if (lastAssistant?.sentiment) {
          setSelectedSentiment(lastAssistant.sentiment)
        }
      }
    } else {
      setMessages([])
      setSelectedSentiment(null)
      // Reload real docs
      const loadDocs = async () => {
        const result = await getDocuments(RAG_ID)
        if (result.success && Array.isArray(result?.documents)) {
          const docs: UploadedFile[] = result.documents.map((d) => ({
            name: d?.fileName ?? 'Unknown',
            size: d?.fileSize ?? 0,
            status: 'success' as const,
          }))
          setUploadedFiles(docs)
        } else {
          setUploadedFiles([])
        }
      }
      loadDocs()
    }
  }, [sampleDataOn])

  const handleUpload = useCallback(async (file: File) => {
    const validTypes = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    if (!validTypes.includes(file.type)) {
      setUploadStatus('Unsupported file type. Please upload PDF, TXT, or DOCX files.')
      return
    }

    setUploading(true)
    setUploadStatus(null)

    const newFile: UploadedFile = { name: file.name, size: file.size, status: 'uploading' }
    setUploadedFiles(prev => [...prev, newFile])

    try {
      const result = await uploadAndTrainDocument(RAG_ID, file)
      setUploadedFiles(prev =>
        prev.map(f => f.name === file.name && f.status === 'uploading' ? { ...f, status: result.success ? 'success' : 'error', message: result?.error } : f)
      )
      if (result.success) {
        setUploadStatus(`"${file.name}" uploaded and trained successfully.`)
      } else {
        setUploadStatus(`Error: ${result?.error ?? 'Upload failed.'}`)
      }
    } catch {
      setUploadedFiles(prev =>
        prev.map(f => f.name === file.name && f.status === 'uploading' ? { ...f, status: 'error' } : f)
      )
      setUploadStatus('Error: Failed to upload file.')
    } finally {
      setUploading(false)
    }
  }, [])

  const handleDeleteFile = useCallback(async (fileName: string) => {
    setUploadedFiles(prev => prev.filter(f => f.name !== fileName))
    try {
      await deleteDocuments(RAG_ID, [fileName])
    } catch {
      // Silently fail - file already removed from UI
    }
  }, [])

  const handleSendMessage = useCallback(async (content: string) => {
    const newMsgCount = msgCounter + 1
    setMsgCounter(newMsgCount)

    const userMsg: ChatMessage = {
      id: `user-${newMsgCount}`,
      role: 'user',
      content,
      timestamp: '',
    }

    setMessages(prev => [...prev, userMsg])
    setIsLoading(true)
    setActiveAgentId(DOCUMENT_QA_AGENT_ID)

    try {
      const qaResult = await callAIAgent(content, DOCUMENT_QA_AGENT_ID)

      const answer = qaResult?.response?.result?.data?.answer
        ?? qaResult?.response?.result?.summary
        ?? qaResult?.response?.result?.answer
        ?? qaResult?.response?.message
        ?? 'I could not find an answer. Please make sure documents are uploaded and try again.'

      const assistantMsg: ChatMessage = {
        id: `assistant-${newMsgCount}`,
        role: 'assistant',
        content: answer,
        timestamp: '',
        sentiment: null,
      }

      setMessages(prev => [...prev, assistantMsg])
      setIsLoading(false)

      // Run sentiment analysis
      setActiveAgentId(SENTIMENT_AGENT_ID)
      setIsSentimentLoading(true)

      try {
        const sentimentResult = await callAIAgent(answer, SENTIMENT_AGENT_ID)
        const sentimentData: SentimentData | null = sentimentResult?.response?.result?.data ?? null

        setMessages(prev =>
          prev.map(m => m.id === assistantMsg.id ? { ...m, sentiment: sentimentData } : m)
        )
        setSelectedSentiment(sentimentData)
      } catch {
        // Sentiment analysis failed silently
      } finally {
        setIsSentimentLoading(false)
        setActiveAgentId(null)
      }
    } catch {
      const errorMsg: ChatMessage = {
        id: `error-${newMsgCount}`,
        role: 'assistant',
        content: 'An error occurred while processing your question. Please try again.',
        timestamp: '',
      }
      setMessages(prev => [...prev, errorMsg])
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }, [msgCounter])

  const handleSelectMessage = useCallback((msg: ChatMessage) => {
    if (msg.sentiment) {
      setSelectedSentiment(msg.sentiment)
      setMobileTab('sentiment')
    }
  }, [])

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-primary/15 flex items-center justify-center">
              <FiFileText className="h-4 w-4 text-primary" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground tracking-tight">DocBot</h1>
              <p className="text-[10px] text-muted-foreground">Document Q&A with Sentiment Analysis</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground hidden sm:block">Sample Data</Label>
            <Switch id="sample-toggle" checked={sampleDataOn} onCheckedChange={setSampleDataOn} />
          </div>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden border-b border-border bg-card">
        <div className="flex">
          <button onClick={() => setMobileTab('chat')} className={`flex-1 py-2.5 text-xs font-medium text-center transition-colors ${mobileTab === 'chat' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}>
            <span className="flex items-center justify-center gap-1.5">
              <FiSend className="h-3.5 w-3.5" />
              Chat
            </span>
          </button>
          <button onClick={() => setMobileTab('sentiment')} className={`flex-1 py-2.5 text-xs font-medium text-center transition-colors ${mobileTab === 'sentiment' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}>
            <span className="flex items-center justify-center gap-1.5">
              <FiSearch className="h-3.5 w-3.5" />
              Sentiment
              {selectedSentiment?.overall_sentiment && (
                <span className={`h-2 w-2 rounded-full inline-block ${selectedSentiment.overall_sentiment === 'positive' ? 'bg-emerald-400' : selectedSentiment.overall_sentiment === 'negative' ? 'bg-rose-400' : selectedSentiment.overall_sentiment === 'mixed' ? 'bg-violet-400' : 'bg-amber-400'}`} />
              )}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
        <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-80px)]">
          {/* Left Column: Upload + Chat */}
          <div className={`flex-1 flex flex-col gap-4 min-h-0 ${mobileTab !== 'chat' ? 'hidden lg:flex' : 'flex'}`}>
            {/* Document Upload */}
            <div className="flex-shrink-0">
              <DocumentUploadArea
                files={uploadedFiles}
                onUpload={handleUpload}
                onDelete={handleDeleteFile}
                uploading={uploading}
                uploadStatus={uploadStatus}
              />
            </div>

            {/* Chat */}
            <div className="flex-1 min-h-0 flex flex-col" style={{ minHeight: '400px' }}>
              <ChatInterface
                messages={messages}
                onSend={handleSendMessage}
                isLoading={isLoading}
                onSelectMessage={handleSelectMessage}
              />
            </div>
          </div>

          {/* Right Column: Sentiment + Agent Status */}
          <div className={`w-full lg:w-80 xl:w-96 flex-shrink-0 flex flex-col gap-4 ${mobileTab !== 'sentiment' ? 'hidden lg:flex' : 'flex'}`}>
            <div className="lg:sticky lg:top-[72px] space-y-4 lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto">
              <SentimentPanel sentiment={selectedSentiment} isLoading={isSentimentLoading} />
              <AgentStatusCard activeAgentId={activeAgentId} />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
