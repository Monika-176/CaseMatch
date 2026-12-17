import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Spinner } from './components/UI';
import LoginPage, { QuickLoginPage } from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import CaseDetailsPage from './pages/CaseDetailsPage';
import { JudgeCasesPage, JudgeHearingsPage } from './pages/JudgePages';
import CriminalHistoryPage from './pages/CriminalHistoryPage';
import SimilarCasesPage from './pages/SimilarCasesPage';
import DailySummariesPage from './pages/DailySummariesPage';
import { NotificationsPage } from './pages/SharedPages';
import { FeatureHome, FilingPage, PartyCases, RegistryPage, AuthorityPage } from './pages/Feature1Pages';
function Guard({children,roles,permission}){const {user,loading}=useAuth();if(loading)return <Spinner/>;if(!user)return <Navigate to="/" replace/>;if((roles&&!roles.includes(user.role))||(permission&&!user.permissions?.includes(permission)))return <Navigate to="/dashboard" replace/>;return <Layout>{children}</Layout>;}
function AppRoutes(){const {user,loading}=useAuth();if(loading)return <Spinner/>;return <Routes>
<Route path="/" element={user?<Navigate to="/dashboard" replace/>:<LoginPage/>}/>
<Route path="/quick-login" element={user?<Navigate to="/dashboard" replace/>:<QuickLoginPage/>}/>
<Route path="/dashboard" element={<Guard><FeatureHome/></Guard>}/>
<Route path="/profile" element={<Guard><ProfilePage/></Guard>}/>
<Route path="/notifications" element={<Guard><NotificationsPage/></Guard>}/>
<Route path="/file-case" element={<Guard roles={['citizen','authorized_filer']}><FilingPage/></Guard>}/>
<Route path="/find-lawyer" element={<Guard roles={['citizen']}><FilingPage/></Guard>}/>
<Route path="/my-cases" element={<Guard roles={['citizen','lawyer','judge','authorized_filer']}>{user?.role==='judge'?<JudgeCasesPage/>:<PartyCases/>}</Guard>}/>
<Route path="/case-requests" element={<Guard roles={['lawyer']}><PartyCases requests/></Guard>}/>
<Route path="/registry" element={<Guard roles={['registry']} permission="registry:review"><RegistryPage/></Guard>}/>
<Route path="/authority" element={<Guard roles={['authority']} permission="allocation:approve"><AuthorityPage/></Guard>}/>
<Route path="/cases/:caseNumber" element={<Guard roles={['citizen','lawyer','judge','authorized_filer']}><CaseDetailsPage/></Guard>}/>
<Route path="/hearings" element={<Guard roles={['judge']}><JudgeHearingsPage/></Guard>}/>
<Route path="/criminal-history" element={<Guard roles={['judge']}><CriminalHistoryPage/></Guard>}/>
<Route path="/similar-cases" element={<Guard roles={['judge']}><SimilarCasesPage/></Guard>}/>
<Route path="/daily-summaries" element={<Guard roles={['judge']}><DailySummariesPage/></Guard>}/>
<Route path="*" element={<Navigate to="/dashboard" replace/>}/>
</Routes>;}
export default function App(){return <AuthProvider><BrowserRouter><AppRoutes/></BrowserRouter></AuthProvider>;}
