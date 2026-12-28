import {useState} from 'react'
import Points from '../components/Feed/FeedPage1'
import TeamFeed from '../components/Feed/FeedPage2'
import Spotlight from '../components/Feed/FeedPage3'

export default function Feed(){
 const [page,select]=useState('feed')
 const back=()=>select('feed')
 if(page==='points')return <Points onNavigateBack={back}/>
 if(page==='spotlight')return <Spotlight onNavigateBack={back}/>
 return <TeamFeed onNavigateToPage2={()=>select('points')} onNavigateToPage3={()=>select('spotlight')}/>
}
