import mongoose from "mongoose";
const connectDB=async ()=>{
    try{
        const connection=await mongoose.connect(String(process.env.DATABASE_URL));
        console.log("mongodb connected "+ connection.ConnectionStates.connected);


        
    }
    catch{
        process.exit(1);

    }
  


}
export default connectDB;